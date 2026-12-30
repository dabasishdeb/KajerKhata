import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { appendKhataAudit } from "./audit-chain";
import type { SessionUser } from "./auth";
import { assertRole } from "./auth";
import { computeAuditHash, generateOneTimeCode, hashPassword, hashPin, sha256Hex } from "./crypto";
import { toEnglishDigits } from "./digits";
import { AppError } from "./errors";
import { parseTakaToPaisa } from "./format";
import { getAuthorizedKhata, verifyWorkerPinOrLock } from "./khata";
import { consumeRateLimit } from "./rate-limit";
import { passwordSchema, phoneSchema, pinSchema } from "./validation";

const RECOVERY_CODE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RATE_WINDOW_MS = 15 * 60 * 1000;

const reasonSchema = z
  .string()
  .trim()
  .min(3, "কারণ কমপক্ষে ৩ অক্ষরের হতে হবে।")
  .max(300, "কারণ ৩০০ অক্ষরের মধ্যে হতে হবে।");

const nonNegativeTakaSchema = z
  .string()
  .trim()
  .transform((val) => {
    const cleaned = toEnglishDigits(val).replace(/[,\s৳]/g, "").trim();
    if (cleaned === "0" || cleaned === "0.0" || cleaned === "0.00") return 0;
    return parseTakaToPaisa(val);
  })
  .refine((val): val is number => val !== null && val >= 0 && val <= 100_000_000, {
    message: "সঠিক টাকার পরিমাণ লিখুন (০ বা তার বেশি)।",
  });

export const disputeSchema = z.object({
  khataId: z.string().min(1),
  recordType: z.enum(["WORK_DAY", "PAYMENT"]),
  recordId: z.string().min(1),
  reason: reasonSchema,
});

export const disputeWithPinSchema = disputeSchema.extend({
  pin: pinSchema,
});

export const resolveDisputeSchema = z.object({
  khataId: z.string().min(1),
  recordType: z.enum(["WORK_DAY", "PAYMENT"]),
  recordId: z.string().min(1),
  decision: z.enum(["CONFIRMED", "REJECTED"]),
  resolutionNote: z
    .string()
    .trim()
    .max(300, "মন্তব্য ৩০০ অক্ষরের মধ্যে হতে হবে।")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const requestCorrectionSchema = z.object({
  khataId: z.string().min(1),
  targetType: z.enum(["WORK_DAY", "PAYMENT"]),
  targetId: z.string().min(1),
  proposedAmount: nonNegativeTakaSchema,
  reason: reasonSchema,
});

export const resolveCorrectionSchema = z.object({
  requestId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
  resolutionNote: z
    .string()
    .trim()
    .max(300, "মন্তব্য ৩০০ অক্ষরের মধ্যে হতে হবে।")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const issueRecoverySchema = z.object({
  userId: z.string().min(1),
  purpose: z.enum(["PASSWORD_RECOVERY", "PIN_RECOVERY"]),
});

export const redeemRecoverySchema = z
  .object({
    phone: phoneSchema,
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
      .refine((v) => v.length >= 6 && v.length <= 16, {
        message: "সঠিক রিকভারি কোড দিন।",
      }),
    purpose: z.enum(["PASSWORD_RECOVERY", "PIN_RECOVERY"]),
    newPassword: z.string().optional(),
    newPin: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.purpose === "PASSWORD_RECOVERY") {
      const p = passwordSchema.safeParse(val.newPassword ?? "");
      if (!p.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: p.error.issues[0]?.message ?? "সঠিক নতুন পাসওয়ার্ড দিন।",
        });
      }
    } else {
      const p = pinSchema.safeParse(val.newPin ?? "");
      if (!p.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: p.error.issues[0]?.message ?? "সঠিক নতুন PIN দিন।",
        });
      }
    }
  });

/**
 * Pure helper computing signed delta paisa for a correction record.
 */
export function computeCorrectionDeltaPaisa(
  originalAmountPaisa: number,
  proposedAmountPaisa: number,
): number {
  return proposedAmountPaisa - originalAmountPaisa;
}

/**
 * Disputes a PENDING record from the OTHER side's own device (Rule 2).
 */
export async function disputeRecord(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  assertRole(actor, ["EMPLOYER", "WORKER"]);

  const parsed = disputeSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "আপত্তির তথ্য সঠিক নয়।",
      400,
    );
  }

  const { khataId, recordType, recordId, reason } = parsed.data;
  const khata = await getAuthorizedKhata(db, actor, khataId);

  await db.$transaction(async (tx) => {
    if (recordType === "WORK_DAY") {
      const rec = await tx.workDay.findFirst({ where: { id: recordId, khataId: khata.id } });
      if (!rec) throw new AppError("NOT_FOUND", "হাজিরা রেকর্ডটি পাওয়া যায়নি।", 404);
      if (rec.status !== "PENDING") {
        throw new AppError("CONFLICT", "শুধু অপেক্ষমাণ রেকর্ডে আপত্তি জানানো যায়।", 409);
      }
      if (rec.createdById === actor.id) {
        throw new AppError("FORBIDDEN", "নিজের তৈরি রেকর্ডে আপত্তি জানানো যাবে না; বাতিল করুন।", 403);
      }

      const updated = await tx.workDay.updateMany({
        where: { id: rec.id, status: "PENDING" },
        data: {
          status: "DISPUTED",
          disputeReason: reason,
          confirmMethod: "OWN_DEVICE",
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "WORK_DAY_DISPUTED",
        entityType: "WorkDay",
        entityId: rec.id,
        payload: { reason, method: "OWN_DEVICE" },
        now,
      });
    } else {
      const rec = await tx.payment.findFirst({ where: { id: recordId, khataId: khata.id } });
      if (!rec) throw new AppError("NOT_FOUND", "পরিশোধ রেকর্ডটি পাওয়া যায়নি।", 404);
      if (rec.status !== "PENDING") {
        throw new AppError("CONFLICT", "শুধু অপেক্ষমাণ রেকর্ডে আপত্তি জানানো যায়।", 409);
      }
      if (rec.createdById === actor.id) {
        throw new AppError("FORBIDDEN", "নিজের তৈরি রেকর্ডে আপত্তি জানানো যাবে না; বাতিল করুন।", 403);
      }

      const updated = await tx.payment.updateMany({
        where: { id: rec.id, status: "PENDING" },
        data: {
          status: "DISPUTED",
          disputeReason: reason,
          confirmMethod: "OWN_DEVICE",
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "PAYMENT_DISPUTED",
        entityType: "Payment",
        entityId: rec.id,
        payload: { reason, method: "OWN_DEVICE" },
        now,
      });
    }
  });
}

/**
 * Worker disputes an employer-created PENDING record on the employer's device using PIN (Rule 7).
 */
export async function disputeRecordWithWorkerPin(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  assertRole(actor, ["EMPLOYER"]);

  const parsed = disputeWithPinSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const { khataId, recordType, recordId, reason, pin } = parsed.data;
  const khata = await getAuthorizedKhata(db, actor, khataId, { requiredRole: "EMPLOYER" });

  if (recordType === "WORK_DAY") {
    const rec = await db.workDay.findFirst({ where: { id: recordId, khataId: khata.id } });
    if (!rec) throw new AppError("NOT_FOUND", "হাজিরা রেকর্ডটি পাওয়া যায়নি।", 404);
    if (rec.status !== "PENDING") {
      throw new AppError("CONFLICT", "শুধু অপেক্ষমাণ রেকর্ডে আপত্তি জানানো যায়।", 409);
    }
    if (rec.createdById !== actor.id) {
      throw new AppError("FORBIDDEN", "শ্রমিকের তৈরি রেকর্ডে PIN ছাড়াই আপত্তি জানান।", 403);
    }
  } else {
    const rec = await db.payment.findFirst({ where: { id: recordId, khataId: khata.id } });
    if (!rec) throw new AppError("NOT_FOUND", "পরিশোধ রেকর্ডটি পাওয়া যায়নি।", 404);
    if (rec.status !== "PENDING") {
      throw new AppError("CONFLICT", "শুধু অপেক্ষমাণ রেকর্ডে আপত্তি জানানো যায়।", 409);
    }
    if (rec.createdById !== actor.id) {
      throw new AppError("FORBIDDEN", "শ্রমিকের তৈরি রেকর্ডে PIN ছাড়াই আপত্তি জানান।", 403);
    }
  }

  await verifyWorkerPinOrLock(db, {
    workerId: khata.workerId,
    khataId: khata.id,
    actorId: actor.id,
    pin,
    now,
  });

  await db.$transaction(async (tx) => {
    if (recordType === "WORK_DAY") {
      const updated = await tx.workDay.updateMany({
        where: { id: recordId, khataId: khata.id, status: "PENDING" },
        data: {
          status: "DISPUTED",
          disputeReason: reason,
          confirmMethod: "EMPLOYER_PIN",
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "WORK_DAY_DISPUTED",
        entityType: "WorkDay",
        entityId: recordId,
        payload: { reason, method: "EMPLOYER_PIN", disputedForWorkerId: khata.workerId },
        now,
      });
    } else {
      const updated = await tx.payment.updateMany({
        where: { id: recordId, khataId: khata.id, status: "PENDING" },
        data: {
          status: "DISPUTED",
          disputeReason: reason,
          confirmMethod: "EMPLOYER_PIN",
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "PAYMENT_DISPUTED",
        entityType: "Payment",
        entityId: recordId,
        payload: { reason, method: "EMPLOYER_PIN", disputedForWorkerId: khata.workerId },
        now,
      });
    }
  });
}

/**
 * Admin resolves a DISPUTED record to CONFIRMED or REJECTED (Rule 2, isolated by isDemo).
 */
export async function resolveDispute(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  assertRole(actor, ["ADMIN"]);

  const parsed = resolveDisputeSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "নিষ্পত্তির তথ্য সঠিক নয়।", 400);
  }

  const { khataId, recordType, recordId, decision, resolutionNote } = parsed.data;
  const khata = await db.khata.findUnique({ where: { id: khataId } });
  if (!khata || khata.isDemo !== actor.isDemo) {
    throw new AppError("NOT_FOUND", "খাতাটি পাওয়া যায়নি।", 404);
  }

  await db.$transaction(async (tx) => {
    if (recordType === "WORK_DAY") {
      const rec = await tx.workDay.findFirst({ where: { id: recordId, khataId: khata.id } });
      if (!rec) throw new AppError("NOT_FOUND", "হাজিরা রেকর্ডটি পাওয়া যায়নি।", 404);
      if (rec.status !== "DISPUTED") {
        throw new AppError("CONFLICT", "শুধু আপত্তি থাকা রেকর্ড নিষ্পত্তি করা যায়।", 409);
      }

      const updated = await tx.workDay.updateMany({
        where: { id: rec.id, status: "DISPUTED" },
        data: {
          status: decision,
          confirmedById: actor.id,
          confirmedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে নিষ্পত্তি হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: `WORK_DAY_DISPUTE_${decision}`,
        entityType: "WorkDay",
        entityId: rec.id,
        payload: { decision, resolutionNote, amountPaisa: rec.amountPaisa },
        now,
      });
    } else {
      const rec = await tx.payment.findFirst({ where: { id: recordId, khataId: khata.id } });
      if (!rec) throw new AppError("NOT_FOUND", "পরিশোধ রেকর্ডটি পাওয়া যায়নি।", 404);
      if (rec.status !== "DISPUTED") {
        throw new AppError("CONFLICT", "শুধু আপত্তি থাকা রেকর্ড নিষ্পত্তি করা যায়।", 409);
      }

      const updated = await tx.payment.updateMany({
        where: { id: rec.id, status: "DISPUTED" },
        data: {
          status: decision,
          confirmedById: actor.id,
          confirmedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে নিষ্পত্তি হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: `PAYMENT_DISPUTE_${decision}`,
        entityType: "Payment",
        entityId: rec.id,
        payload: { decision, resolutionNote, amountPaisa: rec.amountPaisa },
        now,
      });
    }
  });
}

/**
 * Either side asks the admin for a correction to a CONFIRMED record (Rule 3).
 */
export async function requestCorrection(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<{ id: string }> {
  assertRole(actor, ["EMPLOYER", "WORKER"]);

  const parsed = requestCorrectionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "সংশোধন অনুরোধের তথ্য সঠিক নয়।",
      400,
    );
  }

  const { khataId, targetType, targetId, proposedAmount, reason } = parsed.data;
  const khata = await getAuthorizedKhata(db, actor, khataId);

  let originalAmount = 0;
  if (targetType === "WORK_DAY") {
    const rec = await db.workDay.findFirst({ where: { id: targetId, khataId: khata.id } });
    if (!rec) throw new AppError("NOT_FOUND", "মূল হাজিরা রেকর্ড পাওয়া যায়নি।", 404);
    if (rec.status !== "CONFIRMED" || rec.isCorrection) {
      throw new AppError("CONFLICT", "শুধু নিশ্চিত মূল রেকর্ডের সংশোধন চাওয়া যায়।", 409);
    }
    originalAmount = rec.amountPaisa;
  } else {
    const rec = await db.payment.findFirst({ where: { id: targetId, khataId: khata.id } });
    if (!rec) throw new AppError("NOT_FOUND", "মূল পরিশোধ রেকর্ড পাওয়া যায়নি।", 404);
    if (rec.status !== "CONFIRMED" || rec.isCorrection) {
      throw new AppError("CONFLICT", "শুধু নিশ্চিত মূল রেকর্ডের সংশোধন চাওয়া যায়।", 409);
    }
    originalAmount = rec.amountPaisa;
  }

  if (proposedAmount === originalAmount) {
    throw new AppError("VALIDATION_ERROR", "প্রস্তাবিত টাকা মূল টাকার সমান হতে পারে না।", 400);
  }

  return db.$transaction(async (tx) => {
    const created = await tx.correctionRequest.create({
      data: {
        khataId: khata.id,
        targetType,
        targetId,
        requestedById: actor.id,
        proposedAmountPaisa: proposedAmount,
        reason,
        status: "PENDING",
        createdAt: now,
      },
      select: { id: true },
    });

    await appendKhataAudit(tx, {
      khataId: khata.id,
      actorId: actor.id,
      action: "CORRECTION_REQUESTED",
      entityType: "CorrectionRequest",
      entityId: created.id,
      payload: {
        targetType,
        targetId,
        originalAmountPaisa: originalAmount,
        proposedAmountPaisa: proposedAmount,
        reason,
      },
      now,
    });

    return created;
  });
}

/**
 * Admin approves or rejects a correction request.
 * On APPROVED, creates a new CONFIRMED correction record pointing to the original (original stays visible).
 */
export async function resolveCorrectionRequest(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<{ createdRecordId: string | null }> {
  assertRole(actor, ["ADMIN"]);

  const parsed = resolveCorrectionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "সংশোধন নিষ্পত্তির তথ্য সঠিক নয়।", 400);
  }

  const { requestId, decision, resolutionNote } = parsed.data;
  const req = await db.correctionRequest.findUnique({
    where: { id: requestId },
    include: { khata: { select: { id: true, isDemo: true } } },
  });

  if (!req || req.khata.isDemo !== actor.isDemo) {
    throw new AppError("NOT_FOUND", "সংশোধন অনুরোধটি পাওয়া যায়নি।", 404);
  }
  if (req.status !== "PENDING") {
    throw new AppError("CONFLICT", "এই অনুরোধটি ইতিমধ্যে নিষ্পত্তি হয়েছে।", 409);
  }

  return db.$transaction(async (tx) => {
    let createdRecordId: string | null = null;
    let recordedDeltaPaisa: number | null = null;

    if (decision === "APPROVED") {
      if (req.targetType === "WORK_DAY") {
        const orig = await tx.workDay.findFirst({
          where: { id: req.targetId, khataId: req.khataId },
        });
        if (!orig || orig.status !== "CONFIRMED") {
          throw new AppError("CONFLICT", "মূল হাজিরা রেকর্ডটি নিশ্চিত অবস্থায় নেই।", 409);
        }
        const deltaPaisa = computeCorrectionDeltaPaisa(orig.amountPaisa, req.proposedAmountPaisa);
        recordedDeltaPaisa = deltaPaisa;
        const corr = await tx.workDay.create({
          data: {
            khataId: req.khataId,
            workDate: orig.workDate,
            amountPaisa: deltaPaisa,
            note: `সংশোধন (${req.reason})`,
            status: "CONFIRMED",
            createdById: actor.id,
            confirmedById: actor.id,
            confirmedAt: now,
            originalWorkDayId: orig.id,
            isCorrection: true,
            createdAt: now,
          },
          select: { id: true },
        });
        createdRecordId = corr.id;
      } else {
        const orig = await tx.payment.findFirst({
          where: { id: req.targetId, khataId: req.khataId },
        });
        if (!orig || orig.status !== "CONFIRMED") {
          throw new AppError("CONFLICT", "মূল পরিশোধ রেকর্ডটি নিশ্চিত অবস্থায় নেই।", 409);
        }
        const deltaPaisa = computeCorrectionDeltaPaisa(orig.amountPaisa, req.proposedAmountPaisa);
        recordedDeltaPaisa = deltaPaisa;
        const corr = await tx.payment.create({
          data: {
            khataId: req.khataId,
            paymentDate: orig.paymentDate,
            amountPaisa: deltaPaisa,
            note: `সংশোধন (${req.reason})`,
            status: "CONFIRMED",
            createdById: actor.id,
            confirmedById: actor.id,
            confirmedAt: now,
            originalPaymentId: orig.id,
            isCorrection: true,
            createdAt: now,
          },
          select: { id: true },
        });
        createdRecordId = corr.id;
      }
    }

    const updated = await tx.correctionRequest.updateMany({
      where: { id: req.id, status: "PENDING" },
      data: {
        status: decision,
        resolvedById: actor.id,
        resolutionNote,
        createdRecordId,
        resolvedAt: now,
      },
    });
    if (updated.count !== 1) {
      throw new AppError("CONFLICT", "এই অনুরোধটি ইতিমধ্যে নিষ্পত্তি হয়েছে।", 409);
    }

    await appendKhataAudit(tx, {
      khataId: req.khataId,
      actorId: actor.id,
      action: `CORRECTION_${decision}`,
      entityType: "CorrectionRequest",
      entityId: req.id,
      payload: {
        decision,
        targetType: req.targetType,
        targetId: req.targetId,
        proposedAmountPaisa: req.proposedAmountPaisa,
        deltaPaisa: recordedDeltaPaisa,
        createdRecordId,
        resolutionNote,
      },
      now,
    });

    return { createdRecordId };
  });
}

/**
 * Admin issues a one-time recovery code (Rule 8). Demo users cannot be recovered.
 */
export async function issueRecoveryCode(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<{ recoveryCode: string; targetName: string }> {
  assertRole(actor, ["ADMIN"]);

  if (actor.isDemo) {
    throw new AppError(
      "DEMO_RESTRICTED",
      "ডেমো অ্যাকাউন্টের পাসওয়ার্ড বা PIN রিকভারি কোড ইস্যু করা যাবে না।",
      403,
    );
  }

  const parsed = issueRecoverySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "রিকভারি তথ্য সঠিক নয়।", 400);
  }

  const target = await db.user.findUnique({
    where: { id: parsed.data.userId },
    select: { id: true, name: true, isDemo: true, role: true },
  });

  if (!target || target.isDemo !== actor.isDemo || target.isDemo) {
    throw new AppError("FORBIDDEN", "এই অ্যাকাউন্টের জন্য রিকভারি কোড দেওয়া যাবে না।", 403);
  }

  const rawCode = generateOneTimeCode(8);
  const codeHash = sha256Hex(rawCode);
  const expiresAt = new Date(now.getTime() + RECOVERY_CODE_TTL_MS);

  await db.$transaction(async (tx) => {
    await tx.oneTimeCode.updateMany({
      where: {
        userId: target.id,
        purpose: parsed.data.purpose,
        usedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    await tx.oneTimeCode.create({
      data: {
        codeHash,
        purpose: parsed.data.purpose,
        userId: target.id,
        issuedById: actor.id,
        expiresAt,
        createdAt: now,
      },
    });

    const payloadJson = JSON.stringify({
      purpose: parsed.data.purpose,
      targetUserId: target.id,
    });
    await tx.auditLog.create({
      data: {
        khataId: null,
        actorId: actor.id,
        action: "RECOVERY_CODE_ISSUED",
        entityType: "User",
        entityId: target.id,
        payloadJson,
        prevHash: null,
        entryHash: computeAuditHash({
          khataId: null,
          actorId: actor.id,
          action: "RECOVERY_CODE_ISSUED",
          entityType: "User",
          entityId: target.id,
          payloadJson,
          prevHash: null,
          createdAtIso: now.toISOString(),
        }),
        createdAt: now,
      },
    });
  });

  return { recoveryCode: rawCode, targetName: target.name };
}

/**
 * User redeems an admin-issued one-time recovery code to reset password or unlock/reset PIN (Rule 8).
 */
export async function redeemRecoveryCode(
  db: PrismaClient,
  rawInput: unknown,
  rateLimitKey: string,
  now: Date,
): Promise<void> {
  const parsed = redeemRecoverySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const { phone, code, purpose, newPassword, newPin } = parsed.data;

  await consumeRateLimit(db, {
    key: `recover:${rateLimitKey}:${phone}`,
    maxAttempts: 10,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const codeHash = sha256Hex(code);
  const oneTime = await db.oneTimeCode.findUnique({
    where: { codeHash },
    include: {
      user: { select: { id: true, phone: true, isDemo: true, isActive: true } },
    },
  });

  if (
    !oneTime ||
    oneTime.purpose !== purpose ||
    oneTime.usedAt !== null ||
    oneTime.revokedAt !== null ||
    oneTime.expiresAt.getTime() <= now.getTime() ||
    oneTime.user.phone !== phone ||
    oneTime.user.isDemo ||
    !oneTime.user.isActive
  ) {
    throw new AppError("INVALID_CODE", "রিকভারি কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে।", 400);
  }

  const nextPasswordHash =
    purpose === "PASSWORD_RECOVERY" ? await hashPassword(newPassword!) : null;
  const nextPinHash =
    purpose === "PIN_RECOVERY" ? await hashPin(toEnglishDigits(newPin!)) : null;

  await db.$transaction(async (tx) => {
    const claimed = await tx.oneTimeCode.updateMany({
      where: { id: oneTime.id, usedAt: null, revokedAt: null },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      throw new AppError("INVALID_CODE", "এই কোডটি আগেই ব্যবহার করা হয়েছে।", 400);
    }

    if (purpose === "PASSWORD_RECOVERY" && nextPasswordHash) {
      await tx.user.update({
        where: { id: oneTime.user.id },
        data: { passwordHash: nextPasswordHash },
      });
    } else if (purpose === "PIN_RECOVERY" && nextPinHash) {
      await tx.user.update({
        where: { id: oneTime.user.id },
        data: {
          pinHash: nextPinHash,
          pinFailedAttempts: 0,
          pinLockedUntil: null,
        },
      });
    }

    const payloadJson = JSON.stringify({ purpose });
    await tx.auditLog.create({
      data: {
        khataId: null,
        actorId: oneTime.user.id,
        action: purpose === "PASSWORD_RECOVERY" ? "PASSWORD_RECOVERED" : "PIN_RECOVERED",
        entityType: "User",
        entityId: oneTime.user.id,
        payloadJson,
        prevHash: null,
        entryHash: computeAuditHash({
          khataId: null,
          actorId: oneTime.user.id,
          action: purpose === "PASSWORD_RECOVERY" ? "PASSWORD_RECOVERED" : "PIN_RECOVERED",
          entityType: "User",
          entityId: oneTime.user.id,
          payloadJson,
          prevHash: null,
          createdAtIso: now.toISOString(),
        }),
        createdAt: now,
      },
    });
  });
}
