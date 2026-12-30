import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { verifyAuditChainRows } from "@/lib/audit-chain";
import { activateWorker, registerEmployer } from "@/lib/auth";
import {
  addWorkerOrLink,
  cancelRecord,
  confirmRecord,
  confirmRecordWithWorkerPin,
  createPayment,
  createWorkDay,
  getAuthorizedKhata,
  getKhataTotals,
  reissueActivationCode,
  respondKhataLink,
  updateDailyRate,
} from "@/lib/khata";
import { createTestDb } from "./test-db";

let db: PrismaClient;

beforeAll(() => {
  db = createTestDb();
});

afterAll(async () => {
  await db?.$disconnect();
});

describe("core ledger rules (real TEST_DATABASE_URL)", () => {
  const tag = Date.now().toString().slice(-6);
  const empAPhone = `0172${tag}1`.slice(0, 11);
  const empBPhone = `0173${tag}2`.slice(0, 11);
  const workerPhone = `0182${tag}3`.slice(0, 11);
  const now = new Date("2026-12-30T15:00:00.000Z");

  it("enforces employer isolation, rate snapshot, duplicate date, reissue, link accept, PIN lock & hash chain", async () => {
    const empA = (
      await registerEmployer(
        db,
        { name: "মালিক এ", phone: empAPhone, password: "Password#A1" },
        `k-${tag}-a`,
        now,
      )
    ).user;
    const empB = (
      await registerEmployer(
        db,
        { name: "মালিক বি", phone: empBPhone, password: "Password#B1" },
        `k-${tag}-b`,
        now,
      )
    ).user;

    // Add worker under Employer A with ৳600 rate
    const added = await addWorkerOrLink(
      db,
      empA,
      { name: "শ্রমিক টেস্ট", phone: workerPhone, dailyRate: "৬০০" },
      now,
    );
    expect(added.mode).toBe("CREATED");
    expect(added.activationCode).toBeTruthy();

    // Reissue code -> old code must stop working
    const reissued = await reissueActivationCode(db, empA, added.khataId, new Date(now.getTime() + 1000));
    await expect(
      activateWorker(
        db,
        { phone: workerPhone, code: added.activationCode!, password: "WorkerPass#1", pin: "2468" },
        `k-${tag}-old`,
        new Date(now.getTime() + 2000),
      ),
    ).rejects.toThrowError();

    const worker = (
      await activateWorker(
        db,
        { phone: workerPhone, code: reissued.activationCode, password: "WorkerPass#1", pin: "2468" },
        `k-${tag}-new`,
        new Date(now.getTime() + 3000),
      )
    ).user;

    // Employer B cannot read Employer A's khata
    await expect(getAuthorizedKhata(db, empB, added.khataId)).rejects.toThrowError(/প্রবেশাধিকার/);

    // Link existing worker to Employer B -> PENDING_LINK (no duplicate user)
    const linkReq = await addWorkerOrLink(
      db,
      empB,
      { name: "অন্য নাম", phone: workerPhone, dailyRate: "700" },
      new Date(now.getTime() + 4000),
    );
    expect(linkReq.mode).toBe("LINK_REQUESTED");
    const workerCount = await db.user.count({ where: { phone: workerPhone } });
    expect(workerCount).toBe(1);

    await respondKhataLink(db, worker, linkReq.khataId, "ACCEPT", new Date(now.getTime() + 5000));

    // Worked balance example in DB: 3 confirmed days (৳600), 1 pending day (৳600), 1 confirmed payment (৳1000)
    const d1 = await createWorkDay(db, empA, { khataId: added.khataId, workDate: "2026-12-20" }, new Date(now.getTime() + 6000));
    await confirmRecord(db, worker, { khataId: added.khataId, recordType: "WORK_DAY", recordId: d1.id }, new Date(now.getTime() + 7000));

    // Duplicate active work day on same date blocked
    await expect(
      createWorkDay(db, empA, { khataId: added.khataId, workDate: "2026-12-20" }, new Date(now.getTime() + 7500)),
    ).rejects.toThrowError(/আগেই/);

    // Changing daily rate never alters old WorkDay snapshot
    await updateDailyRate(db, empA, { khataId: added.khataId, dailyRate: "800" }, new Date(now.getTime() + 8000));
    const oldDay = await db.workDay.findUniqueOrThrow({ where: { id: d1.id } });
    expect(oldDay.amountPaisa).toBe(60000);

    // Restore rate to 600 for worked example
    await updateDailyRate(db, empA, { khataId: added.khataId, dailyRate: "600" }, new Date(now.getTime() + 9000));
    const d2 = await createWorkDay(db, empA, { khataId: added.khataId, workDate: "2026-12-21" }, new Date(now.getTime() + 10000));
    await confirmRecordWithWorkerPin(
      db,
      empA,
      { khataId: added.khataId, recordType: "WORK_DAY", recordId: d2.id, pin: "2468" },
      new Date(now.getTime() + 11000),
    );
    const d2Confirmed = await db.workDay.findUniqueOrThrow({ where: { id: d2.id } });
    expect(d2Confirmed.confirmMethod).toBe("EMPLOYER_PIN");

    const d3 = await createWorkDay(db, worker, { khataId: added.khataId, workDate: "2026-12-22" }, new Date(now.getTime() + 12000));
    await confirmRecord(db, empA, { khataId: added.khataId, recordType: "WORK_DAY", recordId: d3.id }, new Date(now.getTime() + 13000));

    // Cannot cancel a confirmed record
    await expect(
      cancelRecord(db, empA, { khataId: added.khataId, recordType: "WORK_DAY", recordId: d1.id }, new Date(now.getTime() + 13500)),
    ).rejects.toThrowError();

    // 1 pending day
    await createWorkDay(db, empA, { khataId: added.khataId, workDate: "2026-12-23" }, new Date(now.getTime() + 14000));

    // 1 confirmed payment of ৳1,000
    const p1 = await createPayment(db, empA, { khataId: added.khataId, paymentDate: "2026-12-22", amount: "1000" }, new Date(now.getTime() + 15000));
    await confirmRecord(db, worker, { khataId: added.khataId, recordType: "PAYMENT", recordId: p1.id }, new Date(now.getTime() + 16000));

    const totals = await getKhataTotals(db, added.khataId);
    expect(totals.balancePaisa).toBe(80000);
    expect(totals.pendingWagesPaisa).toBe(60000);

    // Verify per-khata SHA-256 hash chain is intact
    const auditRows = await db.auditLog.findMany({
      where: { khataId: added.khataId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    expect(auditRows.length).toBeGreaterThan(5);
    expect(verifyAuditChainRows(auditRows)).toEqual({ valid: true, brokenAtIndex: null });
  });
});
