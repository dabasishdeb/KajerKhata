import type { PrismaClient, Role } from "@prisma/client";
import { z } from "zod";
import { appendKhataAudit } from "./audit-chain";
import type { SessionUser } from "./auth";
import { assertRole } from "./auth";
import { generateOneTimeCode, hashPassword, sha256Hex, verifyPin } from "./crypto";
import { toBanglaDigits } from "./digits";
import { AppError } from "./errors";
import { parseDhakaDateInput, parseTakaToPaisa } from "./format";
import { computeKhataTotals, type KhataTotals } from "./ledger-math";
import { consumeRateLimit } from "./rate-limit";
import { phoneSchema, pinSchema } from "./validation";

const ACTIVATION_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const PIN_MAX_ATTEMPTS = 5;
const PIN_LOCK_SENTINEL = new Date("9999-12-31T23:59:59.999Z");
const RATE_WINDOW_MS = 15 * 60 * 1000;

const takaAmountSchema = z
  .string()
  .trim()
  .transform((val) => parseTakaToPaisa(val))
  .refine((val): val is number => val !== null && val > 0 && val <= 100_000_000, {
    message: "সঠিক টাকার পরিমাণ লিখুন (০-এর বেশি)।",
  });

const dateSchema = z
  .string()
  .trim()
  .transform((val) => parseDhakaDateInput(val))
  .refine((val): val is Date => val !== null, {
    message: "সঠিক তারিখ দিন (YYYY-MM-DD)।",
  });

const noteSchema = z
  .string()
  .trim()
  .max(200, "নোট ২০০ অক্ষরের মধ্যে হতে হবে।")
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null));

export const addWorkerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "শ্রমিকের নাম কমপক্ষে ২ অক্ষরের হতে হবে।")
    .max(80, "নাম খুব বড়।"),
  phone: phoneSchema,
  dailyRate: takaAmountSchema,
});

export const updateDailyRateSchema = z.object({
  khataId: z.string().min(1),
  dailyRate: takaAmountSchema,
});

export const createWorkDaySchema = z.object({
  khataId: z.string().min(1),
  workDate: dateSchema,
  note: noteSchema,
});

export const createPaymentSchema = z.object({
  khataId: z.string().min(1),
  paymentDate: dateSchema,
  amount: takaAmountSchema,
  note: noteSchema,
});

export const recordActionSchema = z.object({
  khataId: z.string().min(1),
  recordType: z.enum(["WORK_DAY", "PAYMENT"]),
  recordId: z.string().min(1),
});

export const pinConfirmSchema = recordActionSchema.extend({
  pin: pinSchema,
});

/**
 * Verifies a user can access a khata and enforces demo/real isolation.
 */
export async function getAuthorizedKhata(
  db: PrismaClient,
  actor: SessionUser,
  khataId: string,
  options?: { requireActive?: boolean; requiredRole?: Role },
) {
  if (options?.requiredRole && actor.role !== options.requiredRole) {
    throw new AppError("FORBIDDEN", "এই কাজের অনুমতি আপনার নেই।", 403);
  }

  const khata = await db.khata.findUnique({
    where: { id: khataId },
    include: {
      employer: { select: { id: true, name: true, phone: true, isDemo: true } },
      worker: {
        select: {
          id: true,
          name: true,
          phone: true,
          isDemo: true,
          pinHash: true,
          pinFailedAttempts: true,
          pinLockedUntil: true,
        },
      },
    },
  });

  if (!khata || khata.isDemo !== actor.isDemo) {
    throw new AppError("NOT_FOUND", "খাতাটি পাওয়া যায়নি।", 404);
  }

  const isOwner =
    (actor.role === "EMPLOYER" && khata.employerId === actor.id) ||
    (actor.role === "WORKER" && khata.workerId === actor.id);

  if (!isOwner) {
    throw new AppError("FORBIDDEN", "এই খাতায় আপনার প্রবেশাধিকার নেই।", 403);
  }

  if (options?.requireActive !== false && khata.status !== "ACTIVE") {
    throw new AppError("CONFLICT", "শ্রমিক এখনো এই খাতাটি গ্রহণ করেননি।", 409);
  }

  return khata;
}

/**
 * Adds a new worker + khata with activation code, OR if phone already belongs to a worker
 * of the same demo/real pool, creates a PENDING_LINK khata (name hidden until worker accepts).
 */
export async function addWorkerOrLink(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<{
  mode: "CREATED" | "LINK_REQUESTED";
  khataId: string;
  activationCode?: string;
}> {
  assertRole(actor, ["EMPLOYER"]);

  await consumeRateLimit(db, {
    key: `addworker:${actor.id}`,
    maxAttempts: 30,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const parsed = addWorkerSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const { name, phone, dailyRate } = parsed.data;
  const existingUser = await db.user.findUnique({
    where: { phone },
    select: { id: true, role: true, isDemo: true },
  });

  if (existingUser) {
    if (existingUser.role !== "WORKER") {
      throw new AppError("CONFLICT", "এই মোবাইল নম্বরটি অন্য ধরনের অ্যাকাউন্টে ব্যবহৃত।", 409);
    }
    if (existingUser.isDemo !== actor.isDemo) {
      throw new AppError("FORBIDDEN", "ডেমো ও আসল অ্যাকাউন্ট পরস্পরের সাথে যুক্ত করা যাবে না।", 403);
    }

    const existingKhata = await db.khata.findUnique({
      where: {
        employerId_workerId: {
          employerId: actor.id,
          workerId: existingUser.id,
        },
      },
      select: { id: true, status: true },
    });

    if (existingKhata) {
      throw new AppError(
        "CONFLICT",
        existingKhata.status === "ACTIVE"
          ? "এই শ্রমিক আগে থেকেই আপনার খাতায় যুক্ত আছেন।"
          : "এই শ্রমিকের কাছে আগেই অনুরোধ পাঠানো হয়েছে।",
        409,
      );
    }

    const khata = await db.$transaction(async (tx) => {
      const created = await tx.khata.create({
        data: {
          employerId: actor.id,
          workerId: existingUser.id,
          dailyRatePaisa: dailyRate,
          status: "PENDING_LINK",
          isDemo: actor.isDemo,
          createdAt: now,
        },
        select: { id: true },
      });

      await appendKhataAudit(tx, {
        khataId: created.id,
        actorId: actor.id,
        action: "KHATA_LINK_REQUESTED",
        entityType: "Khata",
        entityId: created.id,
        payload: { dailyRatePaisa: dailyRate },
        now,
      });

      return created;
    });

    return { mode: "LINK_REQUESTED", khataId: khata.id };
  }

  // Brand-new worker account + activation code
  const rawCode = generateOneTimeCode(8);
  const codeHash = sha256Hex(rawCode);
  const placeholderHash = await hashPassword(generateOneTimeCode(16));
  const expiresAt = new Date(now.getTime() + ACTIVATION_CODE_TTL_MS);

  const result = await db.$transaction(async (tx) => {
    const worker = await tx.user.create({
      data: {
        name,
        phone,
        passwordHash: placeholderHash,
        pinHash: null,
        role: "WORKER",
        isDemo: actor.isDemo,
        isActive: true,
        createdAt: now,
      },
      select: { id: true },
    });

    const khata = await tx.khata.create({
      data: {
        employerId: actor.id,
        workerId: worker.id,
        dailyRatePaisa: dailyRate,
        status: "ACTIVE",
        isDemo: actor.isDemo,
        createdAt: now,
      },
      select: { id: true },
    });

    await tx.oneTimeCode.create({
      data: {
        codeHash,
        purpose: "WORKER_ACTIVATION",
        userId: worker.id,
        khataId: khata.id,
        issuedById: actor.id,
        expiresAt,
        createdAt: now,
      },
    });

    await appendKhataAudit(tx, {
      khataId: khata.id,
      actorId: actor.id,
      action: "WORKER_ADDED_WITH_CODE",
      entityType: "Khata",
      entityId: khata.id,
      payload: { dailyRatePaisa: dailyRate, workerId: worker.id },
      now,
    });

    return { khataId: khata.id };
  });

  return { mode: "CREATED", khataId: result.khataId, activationCode: rawCode };
}

/**
 * Reissues a worker activation code before the worker has activated their account.
 * Old unused codes are revoked immediately.
 */
export async function reissueActivationCode(
  db: PrismaClient,
  actor: SessionUser,
  khataId: string,
  now: Date,
): Promise<{ activationCode: string }> {
  assertRole(actor, ["EMPLOYER"]);

  await consumeRateLimit(db, {
    key: `reissue:${actor.id}`,
    maxAttempts: 20,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const khata = await getAuthorizedKhata(db, actor, khataId, { requiredRole: "EMPLOYER" });

  if (khata.worker.isDemo) {
    throw new AppError("DEMO_RESTRICTED", "ডেমো শ্রমিকের জন্য নতুন কোড দেওয়া যাবে না।", 403);
  }

  // Only allow reissue if the worker has never activated (no pinHash set yet and no used activation code)
  const usedActivation = await db.oneTimeCode.findFirst({
    where: {
      userId: khata.workerId,
      purpose: "WORKER_ACTIVATION",
      usedAt: { not: null },
    },
    select: { id: true },
  });

  if (usedActivation || khata.worker.pinHash !== null) {
    throw new AppError(
      "CONFLICT",
      "এই শ্রমিক ইতিমধ্যে অ্যাকাউন্ট চালু করেছেন। পাসওয়ার্ড ভুলে গেলে অ্যাডমিনের কাছে রিকভারি কোড চান।",
      409,
    );
  }

  const rawCode = generateOneTimeCode(8);
  const codeHash = sha256Hex(rawCode);
  const expiresAt = new Date(now.getTime() + ACTIVATION_CODE_TTL_MS);

  await db.$transaction(async (tx) => {
    await tx.oneTimeCode.updateMany({
      where: {
        userId: khata.workerId,
        purpose: "WORKER_ACTIVATION",
        usedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    await tx.oneTimeCode.create({
      data: {
        codeHash,
        purpose: "WORKER_ACTIVATION",
        userId: khata.workerId,
        khataId: khata.id,
        issuedById: actor.id,
        expiresAt,
        createdAt: now,
      },
    });

    await appendKhataAudit(tx, {
      khataId: khata.id,
      actorId: actor.id,
      action: "ACTIVATION_CODE_REISSUED",
      entityType: "User",
      entityId: khata.workerId,
      payload: { purpose: "WORKER_ACTIVATION" },
      now,
    });
  });

  return { activationCode: rawCode };
}

/**
 * Worker accepts or rejects a pending link request from a second employer.
 */
export async function respondKhataLink(
  db: PrismaClient,
  actor: SessionUser,
  khataId: string,
  decision: "ACCEPT" | "REJECT",
  now: Date,
): Promise<void> {
  assertRole(actor, ["WORKER"]);
  const khata = await getAuthorizedKhata(db, actor, khataId, {
    requireActive: false,
    requiredRole: "WORKER",
  });

  if (khata.status !== "PENDING_LINK") {
    throw new AppError("CONFLICT", "এই অনুরোধটি আর অপেক্ষমাণ নেই।", 409);
  }

  await db.$transaction(async (tx) => {
    if (decision === "ACCEPT") {
      await tx.khata.update({
        where: { id: khata.id },
        data: { status: "ACTIVE" },
      });
      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "KHATA_LINK_ACCEPTED",
        entityType: "Khata",
        entityId: khata.id,
        payload: { decision: "ACCEPT" },
        now,
      });
    } else {
      await tx.auditLog.deleteMany({ where: { khataId: khata.id } });
      await tx.khata.delete({ where: { id: khata.id } });
    }
  });
}

/**
 * Updates daily rate on a khata. Never alters past WorkDay records (Rule 9).
 */
export async function updateDailyRate(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  assertRole(actor, ["EMPLOYER"]);

  const parsed = updateDailyRateSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "সঠিক মজুরি দিন।",
      400,
    );
  }

  const khata = await getAuthorizedKhata(db, actor, parsed.data.khataId, {
    requiredRole: "EMPLOYER",
  });

  if (khata.dailyRatePaisa === parsed.data.dailyRate) return;

  await db.$transaction(async (tx) => {
    await tx.khata.update({
      where: { id: khata.id },
      data: { dailyRatePaisa: parsed.data.dailyRate },
    });

    await appendKhataAudit(tx, {
      khataId: khata.id,
      actorId: actor.id,
      action: "DAILY_RATE_UPDATED",
      entityType: "Khata",
      entityId: khata.id,
      payload: {
        oldRatePaisa: khata.dailyRatePaisa,
        newRatePaisa: parsed.data.dailyRate,
      },
      now,
    });
  });
}

/**
 * Creates a PENDING work day using the khata's current daily rate snapshot (Rule 9).
 * Only one active non-correction work day is allowed per (khataId, workDate).
 */
export async function createWorkDay(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<{ id: string }> {
  assertRole(actor, ["EMPLOYER", "WORKER"]);

  const parsed = createWorkDaySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const khata = await getAuthorizedKhata(db, actor, parsed.data.khataId);

  const duplicate = await db.workDay.findFirst({
    where: {
      khataId: khata.id,
      workDate: parsed.data.workDate,
      isCorrection: false,
      status: { notIn: ["CANCELLED", "REJECTED"] },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError("CONFLICT", "এই তারিখে আগেই একটি সক্রিয় হাজিরা লেখা আছে।", 409);
  }

  try {
    return await db.$transaction(async (tx) => {
      const created = await tx.workDay.create({
        data: {
          khataId: khata.id,
          workDate: parsed.data.workDate,
          amountPaisa: khata.dailyRatePaisa,
          note: parsed.data.note,
          status: "PENDING",
          createdById: actor.id,
          isCorrection: false,
          createdAt: now,
        },
        select: { id: true },
      });

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "WORK_DAY_CREATED",
        entityType: "WorkDay",
        entityId: created.id,
        payload: {
          workDate: parsed.data.workDate.toISOString().slice(0, 10),
          amountPaisa: khata.dailyRatePaisa,
          note: parsed.data.note,
        },
        now,
      });

      return created;
    });
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      throw new AppError("CONFLICT", "এই তারিখে আগেই একটি সক্রিয় হাজিরা লেখা আছে।", 409);
    }
    throw err;
  }
}

/**
 * Creates a PENDING payment record.
 */
export async function createPayment(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<{ id: string }> {
  assertRole(actor, ["EMPLOYER", "WORKER"]);

  const parsed = createPaymentSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const khata = await getAuthorizedKhata(db, actor, parsed.data.khataId);

  return db.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        khataId: khata.id,
        paymentDate: parsed.data.paymentDate,
        amountPaisa: parsed.data.amount,
        note: parsed.data.note,
        status: "PENDING",
        createdById: actor.id,
        isCorrection: false,
        createdAt: now,
      },
      select: { id: true },
    });

    await appendKhataAudit(tx, {
      khataId: khata.id,
      actorId: actor.id,
      action: "PAYMENT_CREATED",
      entityType: "Payment",
      entityId: created.id,
      payload: {
        paymentDate: parsed.data.paymentDate.toISOString().slice(0, 10),
        amountPaisa: parsed.data.amount,
        note: parsed.data.note,
      },
      now,
    });

    return created;
  });
}

/**
 * Confirms a PENDING record from the OTHER side's own device (Rule 2).
 */
export async function confirmRecord(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  assertRole(actor, ["EMPLOYER", "WORKER"]);

  const parsed = recordActionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "রেকর্ড তথ্য সঠিক নয়।", 400);
  }

  const { khataId, recordType, recordId } = parsed.data;
  const khata = await getAuthorizedKhata(db, actor, khataId);

  await db.$transaction(async (tx) => {
    if (recordType === "WORK_DAY") {
      const record = await tx.workDay.findFirst({
        where: { id: recordId, khataId: khata.id },
      });
      if (!record) throw new AppError("NOT_FOUND", "হাজিরা রেকর্ডটি পাওয়া যায়নি।", 404);
      if (record.status !== "PENDING") {
        throw new AppError("CONFLICT", "শুধু অপেক্ষমাণ রেকর্ড নিশ্চিত করা যায়।", 409);
      }
      if (record.createdById === actor.id) {
        throw new AppError("FORBIDDEN", "নিজের তৈরি রেকর্ড নিজে নিশ্চিত করা যাবে না; অন্য পক্ষ নিশ্চিত করবেন।", 403);
      }

      const updated = await tx.workDay.updateMany({
        where: { id: record.id, status: "PENDING" },
        data: {
          status: "CONFIRMED",
          confirmedById: actor.id,
          confirmMethod: "OWN_DEVICE",
          confirmedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "WORK_DAY_CONFIRMED",
        entityType: "WorkDay",
        entityId: record.id,
        payload: { method: "OWN_DEVICE", amountPaisa: record.amountPaisa },
        now,
      });
    } else {
      const record = await tx.payment.findFirst({
        where: { id: recordId, khataId: khata.id },
      });
      if (!record) throw new AppError("NOT_FOUND", "পরিশোধ রেকর্ডটি পাওয়া যায়নি।", 404);
      if (record.status !== "PENDING") {
        throw new AppError("CONFLICT", "শুধু অপেক্ষমাণ রেকর্ড নিশ্চিত করা যায়।", 409);
      }
      if (record.createdById === actor.id) {
        throw new AppError("FORBIDDEN", "নিজের তৈরি রেকর্ড নিজে নিশ্চিত করা যাবে না; অন্য পক্ষ নিশ্চিত করবেন।", 403);
      }

      const updated = await tx.payment.updateMany({
        where: { id: record.id, status: "PENDING" },
        data: {
          status: "CONFIRMED",
          confirmedById: actor.id,
          confirmMethod: "OWN_DEVICE",
          confirmedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "PAYMENT_CONFIRMED",
        entityType: "Payment",
        entityId: record.id,
        payload: { method: "OWN_DEVICE", amountPaisa: record.amountPaisa },
        now,
      });
    }
  });
}

/**
 * Verifies a worker's PIN for employer-device confirmation (Rule 7).
 * Locks after 5 wrong tries and stays locked until worker changes PIN or uses admin recovery code (Rule 8).
 */
export async function verifyWorkerPinOrLock(
  db: PrismaClient,
  params: {
    workerId: string;
    khataId: string;
    actorId: string;
    pin: string;
    now: Date;
  },
): Promise<void> {
  await consumeRateLimit(db, {
    key: `pinconfirm:${params.khataId}`,
    maxAttempts: 20,
    windowMs: RATE_WINDOW_MS,
    now: params.now,
  });

  const worker = await db.user.findUnique({
    where: { id: params.workerId },
    select: {
      id: true,
      pinHash: true,
      pinFailedAttempts: true,
      pinLockedUntil: true,
    },
  });

  if (!worker || !worker.pinHash) {
    throw new AppError("CONFLICT", "শ্রমিক এখনো নিজের PIN সেট করেননি।", 409);
  }

  if (worker.pinLockedUntil !== null || worker.pinFailedAttempts >= PIN_MAX_ATTEMPTS) {
    throw new AppError(
      "FORBIDDEN",
      "ভুল PIN ৫ বার দেওয়ায় PIN লক হয়ে আছে। শ্রমিককে পাসওয়ার্ড দিয়ে লগইন করে PIN বদলাতে হবে বা অ্যাডমিনের কোড নিতে হবে।",
      403,
    );
  }

  const ok = await verifyPin(params.pin, worker.pinHash);
  if (!ok) {
    const { nextAttempts, locked } = await db.$transaction(async (tx) => {
      const bumped = await tx.user.update({
        where: { id: worker.id },
        data: { pinFailedAttempts: { increment: 1 } },
        select: { pinFailedAttempts: true },
      });
      const isNowLocked = bumped.pinFailedAttempts >= PIN_MAX_ATTEMPTS;

      if (isNowLocked) {
        await tx.user.update({
          where: { id: worker.id },
          data: { pinLockedUntil: PIN_LOCK_SENTINEL },
        });
      }

      await appendKhataAudit(tx, {
        khataId: params.khataId,
        actorId: params.actorId,
        action: isNowLocked ? "WORKER_PIN_LOCKED" : "WORKER_PIN_FAILED",
        entityType: "User",
        entityId: worker.id,
        payload: { failedAttempts: bumped.pinFailedAttempts },
        now: params.now,
      });

      return { nextAttempts: bumped.pinFailedAttempts, locked: isNowLocked };
    });

    if (locked) {
      throw new AppError(
        "FORBIDDEN",
        "ভুল PIN ৫ বার দেওয়ায় PIN লক হয়ে গেছে।",
        403,
      );
    }

    const left = PIN_MAX_ATTEMPTS - nextAttempts;
    throw new AppError(
      "INVALID_CREDENTIALS",
      `PIN সঠিক নয়। আর ${toBanglaDigits(left)} বার চেষ্টা করা যাবে।`,
      401,
    );
  }

  if (worker.pinFailedAttempts > 0) {
    await db.user.update({
      where: { id: worker.id },
      data: { pinFailedAttempts: 0 },
    });
  }
}

/**
 * Confirms an employer-created PENDING record on the employer's device using the worker's PIN (Rule 7).
 */
export async function confirmRecordWithWorkerPin(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  assertRole(actor, ["EMPLOYER"]);

  const parsed = pinConfirmSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const { khataId, recordType, recordId, pin } = parsed.data;
  const khata = await getAuthorizedKhata(db, actor, khataId, { requiredRole: "EMPLOYER" });

  // Verify the record is pending and created by this employer BEFORE checking PIN
  if (recordType === "WORK_DAY") {
    const rec = await db.workDay.findFirst({ where: { id: recordId, khataId: khata.id } });
    if (!rec) throw new AppError("NOT_FOUND", "হাজিরা রেকর্ডটি পাওয়া যায়নি।", 404);
    if (rec.status !== "PENDING") {
      throw new AppError("CONFLICT", "শুধু অপেক্ষমাণ রেকর্ড নিশ্চিত করা যায়।", 409);
    }
    if (rec.createdById !== actor.id) {
      throw new AppError("FORBIDDEN", "শ্রমিকের তৈরি রেকর্ড আপনি নিজেই নিশ্চিত করুন, PIN লাগবে না।", 403);
    }
  } else {
    const rec = await db.payment.findFirst({ where: { id: recordId, khataId: khata.id } });
    if (!rec) throw new AppError("NOT_FOUND", "পরিশোধ রেকর্ডটি পাওয়া যায়নি।", 404);
    if (rec.status !== "PENDING") {
      throw new AppError("CONFLICT", "শুধু অপেক্ষমাণ রেকর্ড নিশ্চিত করা যায়।", 409);
    }
    if (rec.createdById !== actor.id) {
      throw new AppError("FORBIDDEN", "শ্রমিকের তৈরি রেকর্ড আপনি নিজেই নিশ্চিত করুন, PIN লাগবে না।", 403);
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
          status: "CONFIRMED",
          confirmedById: khata.workerId,
          confirmMethod: "EMPLOYER_PIN",
          confirmedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "WORK_DAY_CONFIRMED",
        entityType: "WorkDay",
        entityId: recordId,
        payload: { method: "EMPLOYER_PIN", confirmedForWorkerId: khata.workerId },
        now,
      });
    } else {
      const updated = await tx.payment.updateMany({
        where: { id: recordId, khataId: khata.id, status: "PENDING" },
        data: {
          status: "CONFIRMED",
          confirmedById: khata.workerId,
          confirmMethod: "EMPLOYER_PIN",
          confirmedAt: now,
        },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "PAYMENT_CONFIRMED",
        entityType: "Payment",
        entityId: recordId,
        payload: { method: "EMPLOYER_PIN", confirmedForWorkerId: khata.workerId },
        now,
      });
    }
  });
}

/**
 * Creator cancels their own PENDING record (Rule 2). Confirmed records cannot be cancelled (Rule 3).
 */
export async function cancelRecord(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  assertRole(actor, ["EMPLOYER", "WORKER"]);

  const parsed = recordActionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "রেকর্ড তথ্য সঠিক নয়।", 400);
  }

  const { khataId, recordType, recordId } = parsed.data;
  const khata = await getAuthorizedKhata(db, actor, khataId);

  await db.$transaction(async (tx) => {
    if (recordType === "WORK_DAY") {
      const record = await tx.workDay.findFirst({ where: { id: recordId, khataId: khata.id } });
      if (!record) throw new AppError("NOT_FOUND", "হাজিরা রেকর্ডটি পাওয়া যায়নি।", 404);
      if (record.status !== "PENDING") {
        throw new AppError("CONFLICT", "নিশ্চিত বা নিষ্পত্তি হওয়া রেকর্ড বাতিল করা যাবে না।", 409);
      }
      if (record.createdById !== actor.id) {
        throw new AppError("FORBIDDEN", "শুধু যিনি তৈরি করেছেন তিনিই এটি বাতিল করতে পারবেন।", 403);
      }

      const updated = await tx.workDay.updateMany({
        where: { id: record.id, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "WORK_DAY_CANCELLED",
        entityType: "WorkDay",
        entityId: record.id,
        payload: { amountPaisa: record.amountPaisa },
        now,
      });
    } else {
      const record = await tx.payment.findFirst({ where: { id: recordId, khataId: khata.id } });
      if (!record) throw new AppError("NOT_FOUND", "পরিশোধ রেকর্ডটি পাওয়া যায়নি।", 404);
      if (record.status !== "PENDING") {
        throw new AppError("CONFLICT", "নিশ্চিত বা নিষ্পত্তি হওয়া রেকর্ড বাতিল করা যাবে না।", 409);
      }
      if (record.createdById !== actor.id) {
        throw new AppError("FORBIDDEN", "শুধু যিনি তৈরি করেছেন তিনিই এটি বাতিল করতে পারবেন।", 403);
      }

      const updated = await tx.payment.updateMany({
        where: { id: record.id, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
      if (updated.count !== 1) {
        throw new AppError("CONFLICT", "রেকর্ডটি ইতিমধ্যে পরিবর্তিত হয়েছে।", 409);
      }

      await appendKhataAudit(tx, {
        khataId: khata.id,
        actorId: actor.id,
        action: "PAYMENT_CANCELLED",
        entityType: "Payment",
        entityId: record.id,
        payload: { amountPaisa: record.amountPaisa },
        now,
      });
    }
  });
}

/**
 * Fetches computed totals for a khata.
 */
export async function getKhataTotals(db: PrismaClient, khataId: string): Promise<KhataTotals> {
  const [workDays, payments] = await Promise.all([
    db.workDay.findMany({
      where: { khataId },
      select: { amountPaisa: true, status: true, isCorrection: true },
    }),
    db.payment.findMany({
      where: { khataId },
      select: { amountPaisa: true, status: true, isCorrection: true },
    }),
  ]);
  return computeKhataTotals(workDays, payments);
}

/**
 * Computes which side's mark (মালিক / শ্রমিক) is confirmed, pending, or disputed on a record.
 */
export function getTwoMarks(params: {
  status: "PENDING" | "CONFIRMED" | "DISPUTED" | "REJECTED" | "CANCELLED";
  createdById: string;
  employerId: string;
  workerId: string;
}): {
  employer: "CONFIRMED" | "PENDING" | "DISPUTED" | "INACTIVE";
  worker: "CONFIRMED" | "PENDING" | "DISPUTED" | "INACTIVE";
} {
  if (params.status === "CONFIRMED") {
    return { employer: "CONFIRMED", worker: "CONFIRMED" };
  }
  if (params.status === "DISPUTED") {
    const employerCreated = params.createdById === params.employerId;
    return {
      employer: employerCreated ? "CONFIRMED" : "DISPUTED",
      worker: employerCreated ? "DISPUTED" : "CONFIRMED",
    };
  }
  if (params.status === "PENDING") {
    const employerCreated = params.createdById === params.employerId;
    return {
      employer: employerCreated ? "CONFIRMED" : "PENDING",
      worker: employerCreated ? "PENDING" : "CONFIRMED",
    };
  }
  return { employer: "INACTIVE", worker: "INACTIVE" };
}
