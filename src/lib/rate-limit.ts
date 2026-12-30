import type { PrismaClient } from "@prisma/client";
import { AppError } from "./errors";

export async function consumeRateLimit(
  db: PrismaClient,
  params: {
    key: string;
    maxAttempts: number;
    windowMs: number;
    now: Date;
  },
): Promise<{ allowed: true; remaining: number }> {
  const { key, maxAttempts, windowMs, now } = params;
  const expiresAt = new Date(now.getTime() + windowMs);

  const result = await db.$transaction(async (tx) => {
    const existing = await tx.rateLimitBucket.findUnique({ where: { key } });

    if (!existing || existing.expiresAt.getTime() <= now.getTime()) {
      await tx.rateLimitBucket.upsert({
        where: { key },
        create: { key, count: 1, windowStart: now, expiresAt },
        update: { count: 1, windowStart: now, expiresAt },
      });
      return { count: 1, allowed: true };
    }

    if (existing.count >= maxAttempts) {
      return { count: existing.count, allowed: false };
    }

    const updated = await tx.rateLimitBucket.update({
      where: { key },
      data: { count: { increment: 1 } },
    });

    return { count: updated.count, allowed: updated.count <= maxAttempts };
  });

  if (!result.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
      429,
    );
  }

  return { allowed: true, remaining: Math.max(0, maxAttempts - result.count) };
}
