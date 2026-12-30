import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { verifyAuditChainRows, KHATA_GENESIS_PREV_HASH } from "@/lib/audit-chain";
import type { SessionUser } from "@/lib/auth";
import { computeAuditHash } from "@/lib/crypto";
import {
  formatBalanceLabel,
  formatTakaAbs,
  getDhakaDateString,
  monthDateRange,
  parseDhakaDateInput,
  parseTakaToPaisa,
} from "@/lib/format";
import {
  addWorkerOrLink,
  confirmRecordWithWorkerPin,
  getTwoMarks,
  updateDailyRate,
} from "@/lib/khata";
import { computeKhataTotals } from "@/lib/ledger-math";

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

describe("worked balance example (PLAN.md)", () => {
  it("computes ৳800 balance + ৳600 pending, then ৳500 after ৳300 correction with original kept", () => {
    const workDays = [
      { id: "d1", amountPaisa: 60000, status: "CONFIRMED" as const, isCorrection: false },
      { id: "d2", amountPaisa: 60000, status: "CONFIRMED" as const, isCorrection: false },
      { id: "d3", amountPaisa: 60000, status: "CONFIRMED" as const, isCorrection: false },
      { id: "d4", amountPaisa: 60000, status: "PENDING" as const, isCorrection: false },
    ];
    const payments = [
      { id: "p1", amountPaisa: 100000, status: "CONFIRMED" as const, isCorrection: false },
    ];

    const before = computeKhataTotals(workDays, payments);
    expect(before.confirmedWagesPaisa).toBe(180000);
    expect(before.confirmedPaymentsPaisa).toBe(100000);
    expect(before.balancePaisa).toBe(80000); // ৳800
    expect(before.pendingWagesPaisa).toBe(60000); // ৳600 shown separately
    expect(before.confirmedWorkDayCount).toBe(3);
    expect(before.pendingWorkDayCount).toBe(1);

    // Admin approves correction lowering one confirmed day from ৳600 to ৳300 (-৳300 adjustment)
    const afterWorkDays = [
      ...workDays,
      { id: "d1-corr", amountPaisa: -30000, status: "CONFIRMED" as const, isCorrection: true },
    ];

    const after = computeKhataTotals(afterWorkDays, payments);
    expect(after.balancePaisa).toBe(50000); // ৳500
    expect(after.pendingWagesPaisa).toBe(60000); // pending still separate
    expect(after.confirmedWorkDayCount).toBe(3); // correction does not inflate day count
    // Original ৳600 record is still visible in the list
    expect(afterWorkDays.find((d) => d.id === "d1")?.amountPaisa).toBe(60000);
  });

  it("ignores cancelled and rejected records and labels negative balance as অগ্রিম", () => {
    const totals = computeKhataTotals(
      [
        { amountPaisa: 60000, status: "CANCELLED" },
        { amountPaisa: 60000, status: "REJECTED" },
        { amountPaisa: 60000, status: "DISPUTED" },
      ],
      [{ amountPaisa: 100000, status: "CONFIRMED" }],
    );

    expect(totals.balancePaisa).toBe(-100000);
    const label = formatBalanceLabel(totals.balancePaisa);
    expect(label.isAdvance).toBe(true);
    expect(label.label).toBe("অগ্রিম");
    expect(label.amountText).not.toContain("-");
  });
});

describe("money and Asia/Dhaka date helpers", () => {
  it("parses Bangla and English taka strings into integer paisa", () => {
    expect(parseTakaToPaisa("৬০০")).toBe(60000);
    expect(parseTakaToPaisa("৳১,০০০.৫০")).toBe(100050);
    expect(parseTakaToPaisa("1250")).toBe(125000);
    expect(parseTakaToPaisa("0")).toBeNull();
    expect(parseTakaToPaisa("-500")).toBeNull();
    expect(parseTakaToPaisa("12.345")).toBeNull();
  });

  it("formats integer paisa in Bangla digits without minus signs", () => {
    expect(formatTakaAbs(80000)).toContain("৮০০");
    expect(formatTakaAbs(80000)).toContain("৳");
    expect(formatTakaAbs(-50000)).not.toContain("-");
  });

  it("handles Asia/Dhaka calendar dates accurately across UTC midnight", () => {
    // 2026-12-30 20:00 UTC is 2026-12-31 02:00 in Asia/Dhaka (UTC+6)
    const lateUtc = new Date("2026-12-30T20:00:00.000Z");
    expect(getDhakaDateString(lateUtc)).toBe("2026-12-31");

    const parsed = parseDhakaDateInput("২০২৬-১২-৩০");
    expect(parsed?.toISOString()).toBe("2026-12-30T00:00:00.000Z");
    expect(parseDhakaDateInput("2026-02-30")).toBeNull();

    const range = monthDateRange(2026, 12);
    expect(range.daysInMonth).toBe(31);
  });
});

describe("two marks logic", () => {
  it("renders মালিক and শ্রমিক marks accurately per status and creator", () => {
    const pendingByEmployer = getTwoMarks({
      status: "PENDING",
      createdById: "emp1",
      employerId: "emp1",
      workerId: "w1",
    });
    expect(pendingByEmployer).toEqual({ employer: "CONFIRMED", worker: "PENDING" });

    const pendingByWorker = getTwoMarks({
      status: "PENDING",
      createdById: "w1",
      employerId: "emp1",
      workerId: "w1",
    });
    expect(pendingByWorker).toEqual({ employer: "PENDING", worker: "CONFIRMED" });

    expect(
      getTwoMarks({
        status: "CONFIRMED",
        createdById: "emp1",
        employerId: "emp1",
        workerId: "w1",
      }),
    ).toEqual({ employer: "CONFIRMED", worker: "CONFIRMED" });

    expect(
      getTwoMarks({
        status: "DISPUTED",
        createdById: "emp1",
        employerId: "emp1",
        workerId: "w1",
      }),
    ).toEqual({ employer: "CONFIRMED", worker: "DISPUTED" });
  });
});

describe("audit hash chain verification", () => {
  it("passes for an intact chain and detects tampering", () => {
    const t1 = new Date("2026-12-30T10:00:00.000Z");
    const t2 = new Date("2026-12-30T10:05:00.000Z");

    const row1 = {
      khataId: "k1",
      actorId: "emp1",
      action: "WORK_DAY_CREATED",
      entityType: "WorkDay",
      entityId: "wd1",
      payloadJson: JSON.stringify({ amountPaisa: 60000 }),
      prevHash: KHATA_GENESIS_PREV_HASH,
      createdAt: t1,
      entryHash: "",
    };
    row1.entryHash = computeAuditHash({
      khataId: row1.khataId,
      actorId: row1.actorId,
      action: row1.action,
      entityType: row1.entityType,
      entityId: row1.entityId,
      payloadJson: row1.payloadJson,
      prevHash: row1.prevHash,
      createdAtIso: t1.toISOString(),
    });

    const row2 = {
      khataId: "k1",
      actorId: "w1",
      action: "WORK_DAY_CONFIRMED",
      entityType: "WorkDay",
      entityId: "wd1",
      payloadJson: JSON.stringify({ method: "OWN_DEVICE" }),
      prevHash: row1.entryHash,
      createdAt: t2,
      entryHash: "",
    };
    row2.entryHash = computeAuditHash({
      khataId: row2.khataId,
      actorId: row2.actorId,
      action: row2.action,
      entityType: row2.entityType,
      entityId: row2.entityId,
      payloadJson: row2.payloadJson,
      prevHash: row2.prevHash,
      createdAtIso: t2.toISOString(),
    });

    expect(verifyAuditChainRows([row1, row2])).toEqual({ valid: true, brokenAtIndex: null });

    const tampered = { ...row1, payloadJson: JSON.stringify({ amountPaisa: 30000 }) };
    expect(verifyAuditChainRows([tampered, row2])).toEqual({ valid: false, brokenAtIndex: 0 });
  });
});

describe("role authorization guards", () => {
  it("blocks workers from employer-only actions before hitting DB", async () => {
    const worker = makeUser({ role: "WORKER" });
    const unusedDb = {} as PrismaClient;

    await expect(
      addWorkerOrLink(
        unusedDb,
        worker,
        { name: "X", phone: "01712345678", dailyRate: "500" },
        new Date(),
      ),
    ).rejects.toThrowError(/অনুমতি/);

    await expect(
      updateDailyRate(unusedDb, worker, { khataId: "k1", dailyRate: "700" }, new Date()),
    ).rejects.toThrowError(/অনুমতি/);

    await expect(
      confirmRecordWithWorkerPin(
        unusedDb,
        worker,
        { khataId: "k1", recordType: "WORK_DAY", recordId: "w1", pin: "2468" },
        new Date(),
      ),
    ).rejects.toThrowError(/অনুমতি/);
  });
});
