import crypto from "node:crypto";
import type { PrismaClient, RecordStatus } from "@prisma/client";
import { z } from "zod";
import { appendKhataAudit, verifyAuditChainRows } from "./audit-chain";
import type { SessionUser } from "./auth";
import { assertRole } from "./auth";
import { sha256Hex } from "./crypto";
import { AppError } from "./errors";
import { getAuthorizedKhata } from "./khata";
import { computeKhataTotals } from "./ledger-math";
import { consumeRateLimit } from "./rate-limit";

export const SHARE_LINK_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days
const RATE_WINDOW_MS = 15 * 60 * 1000;

export const PROOF_LIMITATION_TEXT =
  "সীমাবদ্ধতা: এটি শুধু আপনার কাছে থাকা আগের কোডের সাথে পরবর্তী কোনো পরিবর্তন শনাক্ত করে। কাজটি সত্যিই হয়েছে বা কার হাতে ফোন ছিল তা প্রমাণ করে না, এবং এটি কোনো আইনি দলিল নয়।";

export interface ChainCheckResult {
  valid: boolean;
  latestCode: string | null;
  entryCount: number;
  reason: string | null;
}

/**
 * Pure consistency checker: verifies the SHA-256 hash chain AND cross-checks
 * current WorkDay/Payment amounts & statuses against the audit log entries.
 */
export function verifyKhataIntegrityFromRows(params: {
  auditRows: ReadonlyArray<{
    khataId: string | null;
    actorId: string;
    action: string;
    entityType: string;
    entityId: string;
    payloadJson: string;
    prevHash: string | null;
    entryHash: string;
    createdAt: Date;
  }>;
  workDays: ReadonlyArray<{
    id: string;
    amountPaisa: number;
    status: RecordStatus;
    isCorrection: boolean;
  }>;
  payments: ReadonlyArray<{
    id: string;
    amountPaisa: number;
    status: RecordStatus;
    isCorrection: boolean;
  }>;
}): ChainCheckResult {
  const { auditRows, workDays, payments } = params;

  if (auditRows.length === 0) {
    if (workDays.length > 0 || payments.length > 0) {
      return {
        valid: false,
        latestCode: null,
        entryCount: 0,
        reason: "রেকর্ড থাকলেও কোনো অডিট চেইন পাওয়া যায়নি।",
      };
    }
    return {
      valid: true,
      latestCode: null,
      entryCount: 0,
      reason: null,
    };
  }

  const chain = verifyAuditChainRows(auditRows);
  const latestCode = auditRows[auditRows.length - 1].entryHash;

  if (!chain.valid) {
    return {
      valid: false,
      latestCode,
      entryCount: auditRows.length,
      reason: "অডিট লগের হ্যাশ চেইন ভেঙে গেছে বা কোনো সারি পরিবর্তন করা হয়েছে।",
    };
  }

  // Build expected state map from audit log
  const wdExpected = new Map<string, { amountPaisa: number; status: RecordStatus }>();
  const payExpected = new Map<string, { amountPaisa: number; status: RecordStatus }>();

  for (const row of auditRows) {
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(row.payloadJson) as Record<string, unknown>;
    } catch {
      return {
        valid: false,
        latestCode,
        entryCount: auditRows.length,
        reason: "অডিট লগের তথ্য পড়া যায়নি।",
      };
    }

    if (row.action === "WORK_DAY_CREATED" && typeof payload.amountPaisa === "number") {
      wdExpected.set(row.entityId, { amountPaisa: payload.amountPaisa, status: "PENDING" });
    } else if (row.action === "WORK_DAY_CONFIRMED" || row.action === "WORK_DAY_DISPUTE_CONFIRMED") {
      const cur = wdExpected.get(row.entityId);
      if (cur) cur.status = "CONFIRMED";
    } else if (row.action === "WORK_DAY_DISPUTED") {
      const cur = wdExpected.get(row.entityId);
      if (cur) cur.status = "DISPUTED";
    } else if (row.action === "WORK_DAY_DISPUTE_REJECTED") {
      const cur = wdExpected.get(row.entityId);
      if (cur) cur.status = "REJECTED";
    } else if (row.action === "WORK_DAY_CANCELLED") {
      const cur = wdExpected.get(row.entityId);
      if (cur) cur.status = "CANCELLED";
    } else if (row.action === "PAYMENT_CREATED" && typeof payload.amountPaisa === "number") {
      payExpected.set(row.entityId, { amountPaisa: payload.amountPaisa, status: "PENDING" });
    } else if (row.action === "PAYMENT_CONFIRMED" || row.action === "PAYMENT_DISPUTE_CONFIRMED") {
      const cur = payExpected.get(row.entityId);
      if (cur) cur.status = "CONFIRMED";
    } else if (row.action === "PAYMENT_DISPUTED") {
      const cur = payExpected.get(row.entityId);
      if (cur) cur.status = "DISPUTED";
    } else if (row.action === "PAYMENT_DISPUTE_REJECTED") {
      const cur = payExpected.get(row.entityId);
      if (cur) cur.status = "REJECTED";
    } else if (row.action === "PAYMENT_CANCELLED") {
      const cur = payExpected.get(row.entityId);
      if (cur) cur.status = "CANCELLED";
    } else if (
      row.action === "CORRECTION_APPROVED" &&
      typeof payload.createdRecordId === "string" &&
      typeof payload.targetType === "string"
    ) {
      const expectedAmount =
        typeof payload.deltaPaisa === "number" ? payload.deltaPaisa : Number.NaN;
      if (payload.targetType === "WORK_DAY") {
        wdExpected.set(payload.createdRecordId, {
          amountPaisa: expectedAmount,
          status: "CONFIRMED",
        });
      } else if (payload.targetType === "PAYMENT") {
        payExpected.set(payload.createdRecordId, {
          amountPaisa: expectedAmount,
          status: "CONFIRMED",
        });
      }
    }
  }

  for (const wd of workDays) {
    const exp = wdExpected.get(wd.id);
    if (!exp) {
      return {
        valid: false,
        latestCode,
        entryCount: auditRows.length,
        reason: "একটি হাজিরা রেকর্ডের কোনো অডিট লগ পাওয়া যায়নি।",
      };
    }
    if (wd.status !== exp.status) {
      return {
        valid: false,
        latestCode,
        entryCount: auditRows.length,
        reason: "একটি হাজিরা রেকর্ডের অবস্থা অডিট লগের সাথে মিলছে না।",
      };
    }
    if (!Number.isNaN(exp.amountPaisa) && wd.amountPaisa !== exp.amountPaisa) {
      return {
        valid: false,
        latestCode,
        entryCount: auditRows.length,
        reason: "একটি হাজিরা রেকর্ডের টাকা অডিট লগের সাথে মিলছে না।",
      };
    }
  }

  for (const pay of payments) {
    const exp = payExpected.get(pay.id);
    if (!exp) {
      return {
        valid: false,
        latestCode,
        entryCount: auditRows.length,
        reason: "একটি পরিশোধ রেকর্ডের কোনো অডিট লগ পাওয়া যায়নি।",
      };
    }
    if (pay.status !== exp.status) {
      return {
        valid: false,
        latestCode,
        entryCount: auditRows.length,
        reason: "একটি পরিশোধ রেকর্ডের অবস্থা অডিট লগের সাথে মিলছে না।",
      };
    }
    if (!Number.isNaN(exp.amountPaisa) && pay.amountPaisa !== exp.amountPaisa) {
      return {
        valid: false,
        latestCode,
        entryCount: auditRows.length,
        reason: "একটি পরিশোধ রেকর্ডের টাকা অডিট লগের সাথে মিলছে না।",
      };
    }
  }

  return {
    valid: true,
    latestCode,
    entryCount: auditRows.length,
    reason: null,
  };
}

export async function verifyKhataChain(
  db: PrismaClient,
  khataId: string,
): Promise<ChainCheckResult> {
  const [auditRows, workDays, payments] = await Promise.all([
    db.auditLog.findMany({
      where: { khataId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        khataId: true,
        actorId: true,
        action: true,
        entityType: true,
        entityId: true,
        payloadJson: true,
        prevHash: true,
        entryHash: true,
        createdAt: true,
      },
    }),
    db.workDay.findMany({
      where: { khataId },
      select: { id: true, amountPaisa: true, status: true, isCorrection: true },
    }),
    db.payment.findMany({
      where: { khataId },
      select: { id: true, amountPaisa: true, status: true, isCorrection: true },
    }),
  ]);

  return verifyKhataIntegrityFromRows({ auditRows, workDays, payments });
}

/**
 * Generates a read-only share token (>= 128 bits, 192 bits random) expiring in 90 days.
 */
export function generateShareToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export async function createShareLink(
  db: PrismaClient,
  actor: SessionUser,
  khataId: string,
  now: Date,
): Promise<{ id: string; token: string; expiresAt: Date }> {
  assertRole(actor, ["EMPLOYER", "WORKER"]);

  await consumeRateLimit(db, {
    key: `sharecreate:${actor.id}`,
    maxAttempts: 20,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const khata = await getAuthorizedKhata(db, actor, khataId);

  const token = generateShareToken();
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(now.getTime() + SHARE_LINK_TTL_MS);

  const created = await db.$transaction(async (tx) => {
    const link = await tx.shareLink.create({
      data: {
        khataId: khata.id,
        tokenHash,
        createdById: actor.id,
        expiresAt,
        createdAt: now,
      },
      select: { id: true, expiresAt: true },
    });

    await appendKhataAudit(tx, {
      khataId: khata.id,
      actorId: actor.id,
      action: "SHARE_LINK_CREATED",
      entityType: "ShareLink",
      entityId: link.id,
      payload: { expiresAt: expiresAt.toISOString() },
      now,
    });

    return link;
  });

  return { id: created.id, token, expiresAt: created.expiresAt };
}

export async function revokeShareLink(
  db: PrismaClient,
  actor: SessionUser,
  khataId: string,
  linkId: string,
  now: Date,
): Promise<void> {
  assertRole(actor, ["EMPLOYER", "WORKER"]);
  const khata = await getAuthorizedKhata(db, actor, khataId);

  await db.$transaction(async (tx) => {
    const link = await tx.shareLink.findFirst({
      where: { id: linkId, khataId: khata.id },
      select: { id: true, revokedAt: true },
    });

    if (!link) {
      throw new AppError("NOT_FOUND", "শেয়ার লিংকটি পাওয়া যায়নি।", 404);
    }
    if (link.revokedAt !== null) {
      return;
    }

    await tx.shareLink.update({
      where: { id: link.id },
      data: { revokedAt: now, revokedById: actor.id },
    });

    await appendKhataAudit(tx, {
      khataId: khata.id,
      actorId: actor.id,
      action: "SHARE_LINK_REVOKED",
      entityType: "ShareLink",
      entityId: link.id,
      payload: { revoked: true },
      now,
    });
  });
}

/**
 * Public read-only view for a share link.
 * Strictly NEVER queries or returns phone numbers.
 * Returns null if the token is missing, revoked, or expired.
 */
export async function getPublicShareView(
  db: PrismaClient,
  rawToken: string,
  rateLimitKey: string,
  now: Date,
) {
  await consumeRateLimit(db, {
    key: `shareview:${rateLimitKey}`,
    maxAttempts: 60,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
    return null;
  }

  const tokenHash = sha256Hex(rawToken);
  const link = await db.shareLink.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      khataId: true,
      expiresAt: true,
      revokedAt: true,
      khata: {
        select: {
          id: true,
          employerId: true,
          workerId: true,
          dailyRatePaisa: true,
          employer: { select: { name: true } }, // NO phone!
          worker: { select: { name: true } }, // NO phone!
        },
      },
    },
  });

  if (!link || link.revokedAt !== null || link.expiresAt.getTime() <= now.getTime()) {
    return null;
  }

  const [workDays, payments, chainCheck] = await Promise.all([
    db.workDay.findMany({
      where: { khataId: link.khataId },
      select: {
        id: true,
        workDate: true,
        amountPaisa: true,
        note: true,
        status: true,
        createdById: true,
        isCorrection: true,
      },
      orderBy: [{ workDate: "asc" }, { createdAt: "asc" }],
    }),
    db.payment.findMany({
      where: { khataId: link.khataId },
      select: {
        id: true,
        paymentDate: true,
        amountPaisa: true,
        note: true,
        status: true,
        createdById: true,
        isCorrection: true,
      },
      orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }],
    }),
    verifyKhataChain(db, link.khataId),
  ]);

  const totals = computeKhataTotals(workDays, payments);

  return {
    expiresAt: link.expiresAt,
    khata: link.khata,
    workDays,
    payments,
    totals,
    chainCheck,
  };
}

export const verifyCodeInputSchema = z.object({
  token: z.string().min(16).max(128),
  code: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase().replace(/\s+/g, ""))
    .refine((v) => /^[a-f0-9]{12,64}$/.test(v), {
      message: "সঠিক চেইন কোড দিন (কমপক্ষে ১২টি হেক্স অক্ষর)।",
    }),
});

/**
 * Checks whether a printed chain code (full or prefix >= 12 hex chars) exists in the khata's audit history.
 * Rate-limited; returns nothing for revoked or expired share links.
 */
export async function checkPrintedCodeOnShare(
  db: PrismaClient,
  rawInput: unknown,
  rateLimitKey: string,
  now: Date,
): Promise<{ found: boolean; isLatest: boolean; matchedAt: Date | null }> {
  await consumeRateLimit(db, {
    key: `sharecheck:${rateLimitKey}`,
    maxAttempts: 30,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const parsed = verifyCodeInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "কোডটি সঠিক নয়।",
      400,
    );
  }

  const tokenHash = sha256Hex(parsed.data.token);
  const link = await db.shareLink.findUnique({
    where: { tokenHash },
    select: { khataId: true, expiresAt: true, revokedAt: true },
  });

  if (!link || link.revokedAt !== null || link.expiresAt.getTime() <= now.getTime()) {
    throw new AppError("NOT_FOUND", "শেয়ার লিংকটি মেয়াদোত্তীর্ণ বা বাতিল করা হয়েছে।", 404);
  }

  const rows = await db.auditLog.findMany({
    where: { khataId: link.khataId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { entryHash: true, createdAt: true },
  });

  const query = parsed.data.code;
  const matchIdx = rows.findIndex((r) => r.entryHash.startsWith(query));
  if (matchIdx === -1) {
    return { found: false, isLatest: false, matchedAt: null };
  }

  return {
    found: true,
    isLatest: matchIdx === rows.length - 1,
    matchedAt: rows[matchIdx].createdAt,
  };
}
