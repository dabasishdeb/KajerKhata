import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { SessionUser } from "@/lib/auth";
import { computeKhataTotals } from "@/lib/ledger-math";
import {
  computeCorrectionDeltaPaisa,
  disputeRecord,
  issueRecoveryCode,
  requestCorrectionSchema,
  resolveCorrectionRequest,
  resolveDispute,
} from "@/lib/phase4";

const makeUser = (overrides: Partial<SessionUser>): SessionUser => ({
  id: "u1",
  name: "Test",
  phone: "01712345678",
  role: "EMPLOYER",
  isDemo: false,
  hasPin: false,
  isPinLocked: false,
  pinLockedUntil: null,
  ...overrides,
});

describe("Phase 4 correction delta and worked balance example", () => {
  it("computes correction delta lowering ৳600 day to ৳300 -> balance ৳800 to ৳500", () => {
    const originalDay = 60000;
    const proposedDay = 30000;
    const delta = computeCorrectionDeltaPaisa(originalDay, proposedDay);
    expect(delta).toBe(-30000);

    const after = computeKhataTotals(
      [
        { amountPaisa: 60000, status: "CONFIRMED", isCorrection: false },
        { amountPaisa: 60000, status: "CONFIRMED", isCorrection: false },
        { amountPaisa: 60000, status: "CONFIRMED", isCorrection: false },
        { amountPaisa: 60000, status: "PENDING", isCorrection: false },
        { amountPaisa: delta, status: "CONFIRMED", isCorrection: true },
      ],
      [{ amountPaisa: 100000, status: "CONFIRMED", isCorrection: false }],
    );

    expect(after.balancePaisa).toBe(50000); // ৳500
    expect(after.pendingWagesPaisa).toBe(60000); // ৳600 separate
    expect(after.confirmedWorkDayCount).toBe(3);
  });

  it("validates Bangla digit proposed amount including zero", () => {
    const parsedZero = requestCorrectionSchema.safeParse({
      khataId: "k1",
      targetType: "WORK_DAY",
      targetId: "wd1",
      proposedAmount: "০",
      reason: "ভুল দিন লেখা হয়েছে",
    });
    expect(parsedZero.success).toBe(true);
    if (parsedZero.success) expect(parsedZero.data.proposedAmount).toBe(0);

    const parsedBangla = requestCorrectionSchema.safeParse({
      khataId: "k1",
      targetType: "WORK_DAY",
      targetId: "wd1",
      proposedAmount: "৩০০",
      reason: "অর্ধেক দিন কাজ",
    });
    expect(parsedBangla.success).toBe(true);
    if (parsedBangla.success) expect(parsedBangla.data.proposedAmount).toBe(30000);
  });
});

describe("Phase 4 role and demo guards", () => {
  it("blocks non-admins from resolving disputes, corrections, or issuing recovery codes", async () => {
    const unusedDb = {} as PrismaClient;
    const worker = makeUser({ role: "WORKER" });
    const employer = makeUser({ role: "EMPLOYER" });
    const demoAdmin = makeUser({ role: "ADMIN", isDemo: true });

    await expect(
      resolveDispute(
        unusedDb,
        employer,
        { khataId: "k1", recordType: "WORK_DAY", recordId: "wd1", decision: "CONFIRMED" },
        new Date(),
      ),
    ).rejects.toThrowError(/অনুমতি/);

    await expect(
      resolveCorrectionRequest(
        unusedDb,
        worker,
        { requestId: "r1", decision: "APPROVED" },
        new Date(),
      ),
    ).rejects.toThrowError(/অনুমতি/);

    await expect(
      issueRecoveryCode(
        unusedDb,
        demoAdmin,
        { userId: "u2", purpose: "PASSWORD_RECOVERY" },
        new Date(),
      ),
    ).rejects.toThrowError(/ডেমো/);

    await expect(
      disputeRecord(
        unusedDb,
        makeUser({ role: "ADMIN" }),
        { khataId: "k1", recordType: "WORK_DAY", recordId: "wd1", reason: "wrong" },
        new Date(),
      ),
    ).rejects.toThrowError(/অনুমতি/);
  });
});
