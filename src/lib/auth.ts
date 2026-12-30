import type { PrismaClient, Role } from "@prisma/client";
import {
  computeAuditHash,
  generateSessionToken,
  hashPassword,
  hashPin,
  sha256Hex,
  verifyPassword,
} from "./crypto";
import { AppError } from "./errors";
import { consumeRateLimit } from "./rate-limit";
import {
  activateWorkerSchema,
  changePasswordSchema,
  changePinSchema,
  loginSchema,
  registerEmployerSchema,
} from "./validation";

export const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export interface SessionUser {
  id: string;
  name: string;
  phone: string;
  role: Role;
  isDemo: boolean;
  hasPin: boolean;
  isPinLocked: boolean;
  pinLockedUntil: Date | null;
}

export function homePathForRole(role: Role): string {
  switch (role) {
    case "EMPLOYER":
      return "/employer";
    case "WORKER":
      return "/worker";
    case "ADMIN":
      return "/admin";
  }
}

export function assertRole(user: SessionUser | null, allowedRoles: Role[]): SessionUser {
  if (!user) {
    throw new AppError("UNAUTHORIZED", "প্রথমে লগইন করুন।", 401);
  }
  if (!allowedRoles.includes(user.role)) {
    throw new AppError("FORBIDDEN", "এই পাতায় আপনার অনুমতি নেই।", 403);
  }
  return user;
}

export async function createSession(
  db: PrismaClient,
  userId: string,
  now: Date,
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);

  await db.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
      createdAt: now,
    },
  });

  return { token, expiresAt };
}

export async function getSessionUser(
  db: PrismaClient,
  rawToken: string | undefined,
  now: Date,
): Promise<SessionUser | null> {
  if (!rawToken) return null;
  const tokenHash = sha256Hex(rawToken);

  const session = await db.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          role: true,
          isDemo: true,
          isActive: true,
          pinHash: true,
          pinLockedUntil: true,
        },
      },
    },
  });

  if (!session || session.expiresAt.getTime() <= now.getTime() || !session.user.isActive) {
    return null;
  }

  return {
    id: session.user.id,
    name: session.user.name,
    phone: session.user.phone,
    role: session.user.role,
    isDemo: session.user.isDemo,
    hasPin: session.user.pinHash !== null,
    isPinLocked:
      session.user.pinLockedUntil !== null &&
      session.user.pinLockedUntil.getTime() > now.getTime(),
    pinLockedUntil: session.user.pinLockedUntil,
  };
}

export async function deleteSession(db: PrismaClient, rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const tokenHash = sha256Hex(rawToken);
  await db.session.deleteMany({ where: { tokenHash } });
}

export async function registerEmployer(
  db: PrismaClient,
  rawInput: unknown,
  rateLimitKey: string,
  now: Date,
): Promise<{ user: SessionUser; token: string; expiresAt: Date }> {
  await consumeRateLimit(db, {
    key: `register:${rateLimitKey}`,
    maxAttempts: 10,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const parsed = registerEmployerSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const { name, phone, password } = parsed.data;
  const existing = await db.user.findUnique({ where: { phone }, select: { id: true } });
  if (existing) {
    throw new AppError("CONFLICT", "এই মোবাইল নম্বর দিয়ে আগেই অ্যাকাউন্ট খোলা আছে।", 409);
  }

  const passwordHash = await hashPassword(password);
  const token = generateSessionToken();
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);

  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name,
        phone,
        passwordHash,
        role: "EMPLOYER",
        isDemo: false,
        isActive: true,
        createdAt: now,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        isDemo: true,
        pinHash: true,
        pinLockedUntil: true,
      },
    });

    await tx.session.create({
      data: {
        tokenHash,
        userId: created.id,
        expiresAt,
        createdAt: now,
      },
    });

    const payloadJson = JSON.stringify({ role: created.role, name: created.name });
    await tx.auditLog.create({
      data: {
        khataId: null,
        actorId: created.id,
        action: "EMPLOYER_REGISTERED",
        entityType: "User",
        entityId: created.id,
        payloadJson,
        prevHash: null,
        entryHash: computeAuditHash({
          khataId: null,
          actorId: created.id,
          action: "EMPLOYER_REGISTERED",
          entityType: "User",
          entityId: created.id,
          payloadJson,
          prevHash: null,
          createdAtIso: now.toISOString(),
        }),
        createdAt: now,
      },
    });

    return created;
  });

  return {
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      isDemo: user.isDemo,
      hasPin: user.pinHash !== null,
      isPinLocked:
        user.pinLockedUntil !== null && user.pinLockedUntil.getTime() > now.getTime(),
      pinLockedUntil: user.pinLockedUntil,
    },
    token,
    expiresAt,
  };
}

export async function loginUser(
  db: PrismaClient,
  rawInput: unknown,
  rateLimitKey: string,
  now: Date,
): Promise<{ user: SessionUser; token: string; expiresAt: Date }> {
  const parsed = loginSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "মোবাইল নম্বর ও পাসওয়ার্ড দিন।",
      400,
    );
  }

  const { phone, password } = parsed.data;

  await consumeRateLimit(db, {
    key: `login:${rateLimitKey}:${phone}`,
    maxAttempts: 10,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const user = await db.user.findUnique({
    where: { phone },
    select: {
      id: true,
      name: true,
      phone: true,
      role: true,
      isDemo: true,
      isActive: true,
      passwordHash: true,
      pinHash: true,
      pinLockedUntil: true,
    },
  });

  if (!user || !user.isActive) {
    throw new AppError("INVALID_CREDENTIALS", "মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।", 401);
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    throw new AppError("INVALID_CREDENTIALS", "মোবাইল নম্বর বা পাসওয়ার্ড সঠিক নয়।", 401);
  }

  const { token, expiresAt } = await createSession(db, user.id, now);

  return {
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      isDemo: user.isDemo,
      hasPin: user.pinHash !== null,
      isPinLocked:
        user.pinLockedUntil !== null && user.pinLockedUntil.getTime() > now.getTime(),
      pinLockedUntil: user.pinLockedUntil,
    },
    token,
    expiresAt,
  };
}

export async function activateWorker(
  db: PrismaClient,
  rawInput: unknown,
  rateLimitKey: string,
  now: Date,
): Promise<{ user: SessionUser; token: string; expiresAt: Date }> {
  const parsed = activateWorkerSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const { phone, code, password, pin } = parsed.data;

  await consumeRateLimit(db, {
    key: `activate:${rateLimitKey}:${phone}`,
    maxAttempts: 10,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const codeHash = sha256Hex(code);
  const oneTime = await db.oneTimeCode.findUnique({
    where: { codeHash },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          role: true,
          isDemo: true,
          isActive: true,
        },
      },
    },
  });

  if (
    !oneTime ||
    oneTime.purpose !== "WORKER_ACTIVATION" ||
    oneTime.usedAt !== null ||
    oneTime.revokedAt !== null ||
    oneTime.expiresAt.getTime() <= now.getTime() ||
    oneTime.user.phone !== phone ||
    oneTime.user.role !== "WORKER" ||
    oneTime.user.isDemo ||
    !oneTime.user.isActive
  ) {
    throw new AppError("INVALID_CODE", "অ্যাক্টিভেশন কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে।", 400);
  }

  const passwordHash = await hashPassword(password);
  const pinHash = await hashPin(pin);
  const token = generateSessionToken();
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);

  const updatedUser = await db.$transaction(async (tx) => {
    const claimed = await tx.oneTimeCode.updateMany({
      where: {
        id: oneTime.id,
        usedAt: null,
        revokedAt: null,
      },
      data: { usedAt: now },
    });

    if (claimed.count !== 1) {
      throw new AppError("INVALID_CODE", "এই কোডটি আগেই ব্যবহার করা হয়েছে।", 400);
    }

    const updated = await tx.user.update({
      where: { id: oneTime.user.id },
      data: {
        passwordHash,
        pinHash,
        pinFailedAttempts: 0,
        pinLockedUntil: null,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        isDemo: true,
        pinHash: true,
        pinLockedUntil: true,
      },
    });

    await tx.session.create({
      data: {
        tokenHash,
        userId: updated.id,
        expiresAt,
        createdAt: now,
      },
    });

    const payloadJson = JSON.stringify({ purpose: "WORKER_ACTIVATION" });
    await tx.auditLog.create({
      data: {
        khataId: null,
        actorId: updated.id,
        action: "WORKER_ACTIVATED",
        entityType: "User",
        entityId: updated.id,
        payloadJson,
        prevHash: null,
        entryHash: computeAuditHash({
          khataId: null,
          actorId: updated.id,
          action: "WORKER_ACTIVATED",
          entityType: "User",
          entityId: updated.id,
          payloadJson,
          prevHash: null,
          createdAtIso: now.toISOString(),
        }),
        createdAt: now,
      },
    });

    return updated;
  });

  return {
    user: {
      id: updatedUser.id,
      name: updatedUser.name,
      phone: updatedUser.phone,
      role: updatedUser.role,
      isDemo: updatedUser.isDemo,
      hasPin: updatedUser.pinHash !== null,
      isPinLocked:
        updatedUser.pinLockedUntil !== null &&
        updatedUser.pinLockedUntil.getTime() > now.getTime(),
      pinLockedUntil: updatedUser.pinLockedUntil,
    },
    token,
    expiresAt,
  };
}

export async function changePassword(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  if (actor.isDemo) {
    throw new AppError(
      "DEMO_RESTRICTED",
      "ডেমো অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন করা যাবে না।",
      403,
    );
  }

  await consumeRateLimit(db, {
    key: `pwchange:${actor.id}`,
    maxAttempts: 10,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const parsed = changePasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const user = await db.user.findUnique({
    where: { id: actor.id },
    select: { id: true, passwordHash: true, isDemo: true },
  });

  if (!user || user.isDemo) {
    throw new AppError(
      "DEMO_RESTRICTED",
      "ডেমো অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন করা যাবে না।",
      403,
    );
  }

  const ok = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
  if (!ok) {
    throw new AppError("INVALID_CREDENTIALS", "বর্তমান পাসওয়ার্ড সঠিক নয়।", 401);
  }

  const nextHash = await hashPassword(parsed.data.newPassword);

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: nextHash },
    });

    const payloadJson = JSON.stringify({ changed: "password" });
    await tx.auditLog.create({
      data: {
        khataId: null,
        actorId: user.id,
        action: "USER_PASSWORD_CHANGED",
        entityType: "User",
        entityId: user.id,
        payloadJson,
        prevHash: null,
        entryHash: computeAuditHash({
          khataId: null,
          actorId: user.id,
          action: "USER_PASSWORD_CHANGED",
          entityType: "User",
          entityId: user.id,
          payloadJson,
          prevHash: null,
          createdAtIso: now.toISOString(),
        }),
        createdAt: now,
      },
    });
  });
}

export async function changePin(
  db: PrismaClient,
  actor: SessionUser,
  rawInput: unknown,
  now: Date,
): Promise<void> {
  if (actor.isDemo) {
    throw new AppError(
      "DEMO_RESTRICTED",
      "ডেমো অ্যাকাউন্টের PIN পরিবর্তন করা যাবে না।",
      403,
    );
  }

  await consumeRateLimit(db, {
    key: `pinchange:${actor.id}`,
    maxAttempts: 10,
    windowMs: RATE_WINDOW_MS,
    now,
  });

  const parsed = changePinSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AppError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "তথ্য সঠিক নয়।",
      400,
    );
  }

  const user = await db.user.findUnique({
    where: { id: actor.id },
    select: { id: true, passwordHash: true, isDemo: true },
  });

  if (!user || user.isDemo) {
    throw new AppError(
      "DEMO_RESTRICTED",
      "ডেমো অ্যাকাউন্টের PIN পরিবর্তন করা যাবে না।",
      403,
    );
  }

  const ok = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
  if (!ok) {
    throw new AppError("INVALID_CREDENTIALS", "বর্তমান পাসওয়ার্ড সঠিক নয়।", 401);
  }

  const nextPinHash = await hashPin(parsed.data.newPin);

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        pinHash: nextPinHash,
        pinFailedAttempts: 0,
        pinLockedUntil: null,
      },
    });

    const payloadJson = JSON.stringify({ changed: "pin" });
    await tx.auditLog.create({
      data: {
        khataId: null,
        actorId: user.id,
        action: "USER_PIN_CHANGED",
        entityType: "User",
        entityId: user.id,
        payloadJson,
        prevHash: null,
        entryHash: computeAuditHash({
          khataId: null,
          actorId: user.id,
          action: "USER_PIN_CHANGED",
          entityType: "User",
          entityId: user.id,
          payloadJson,
          prevHash: null,
          createdAtIso: now.toISOString(),
        }),
        createdAt: now,
      },
    });
  });
}
