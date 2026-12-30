import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  activateWorker,
  changePassword,
  changePin,
  getSessionUser,
  loginUser,
  registerEmployer,
} from "@/lib/auth";
import { generateOneTimeCode, hashPassword, sha256Hex } from "@/lib/crypto";
import { resetDemoData, seedDemoAccounts } from "@/lib/demo";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createTestDb } from "./test-db";

let db: PrismaClient;

beforeAll(() => {
  db = createTestDb();
});

afterAll(async () => {
  await db?.$disconnect();
});

describe("auth & permissions (real TEST_DATABASE_URL)", () => {
  const runTag = Date.now().toString().slice(-6);
  const empPhone = `0171${runTag}1`.slice(0, 11);
  const workerPhone = `0181${runTag}2`.slice(0, 11);
  const now = new Date("2026-12-30T15:00:00.000Z");

  it("registers an employer, creates session, logs in, and rejects duplicate phone", async () => {
    const res = await registerEmployer(
      db,
      { name: "টেস্ট মালিক", phone: empPhone, password: "TestPassword#1" },
      `test-${runTag}`,
      now,
    );
    expect(res.user.role).toBe("EMPLOYER");
    expect(res.user.isDemo).toBe(false);

    const sessionUser = await getSessionUser(db, res.token, now);
    expect(sessionUser?.id).toBe(res.user.id);

    await expect(
      registerEmployer(
        db,
        { name: "ডুপ্লিকেট", phone: empPhone, password: "TestPassword#1" },
        `test-${runTag}`,
        now,
      ),
    ).rejects.toThrowError(/আগেই/);

    const loginRes = await loginUser(
      db,
      { phone: empPhone, password: "TestPassword#1" },
      `test-${runTag}`,
      now,
    );
    expect(loginRes.user.id).toBe(res.user.id);
  });

  it("activates a worker with a one-time code and rejects reusing it", async () => {
    const employer = await db.user.findUniqueOrThrow({ where: { phone: empPhone } });
    const rawCode = generateOneTimeCode(8);
    const placeholderHash = await hashPassword(generateOneTimeCode(16));

    const worker = await db.user.create({
      data: {
        name: "টেস্ট শ্রমিক",
        phone: workerPhone,
        passwordHash: placeholderHash,
        role: "WORKER",
        isDemo: false,
      },
    });

    await db.oneTimeCode.create({
      data: {
        codeHash: sha256Hex(rawCode),
        purpose: "WORKER_ACTIVATION",
        userId: worker.id,
        issuedById: employer.id,
        expiresAt: new Date(now.getTime() + 86_400_000),
      },
    });

    const activated = await activateWorker(
      db,
      { phone: workerPhone, code: rawCode, password: "WorkerPass#1", pin: "৪৮২৬" },
      `test-${runTag}`,
      now,
    );
    expect(activated.user.role).toBe("WORKER");
    expect(activated.user.hasPin).toBe(true);

    await expect(
      activateWorker(
        db,
        { phone: workerPhone, code: rawCode, password: "WorkerPass#2", pin: "1111" },
        `test-${runTag}`,
        now,
      ),
    ).rejects.toThrowError();

    await changePassword(
      db,
      activated.user,
      { currentPassword: "WorkerPass#1", newPassword: "WorkerPass#2" },
      now,
    );
    await changePin(
      db,
      activated.user,
      { currentPassword: "WorkerPass#2", newPin: "1357" },
      now,
    );
  });

  it("enforces PostgreSQL rate limiting", async () => {
    const key = `rl-test-${runTag}`;
    for (let i = 0; i < 3; i += 1) {
      await consumeRateLimit(db, { key, maxAttempts: 3, windowMs: 60_000, now });
    }
    await expect(
      consumeRateLimit(db, { key, maxAttempts: 3, windowMs: 60_000, now }),
    ).rejects.toThrowError(/অনেকবার/);
  });

  it("seeds and resets demo data without touching real accounts", async () => {
    await seedDemoAccounts(db, now);
    const beforeReal = await db.user.findUnique({ where: { phone: empPhone } });
    expect(beforeReal?.isDemo).toBe(false);

    await resetDemoData(db, now);
    const afterReal = await db.user.findUnique({ where: { phone: empPhone } });
    expect(afterReal?.id).toBe(beforeReal?.id);

    const demoAdmin = await db.user.findUnique({ where: { phone: "01700000001" } });
    expect(demoAdmin?.isDemo).toBe(true);
    expect(demoAdmin?.role).toBe("ADMIN");
  });
});
