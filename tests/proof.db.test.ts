import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { activateWorker, registerEmployer } from "@/lib/auth";
import { addWorkerOrLink, confirmRecord, createWorkDay } from "@/lib/khata";
import {
  checkPrintedCodeOnShare,
  createShareLink,
  getPublicShareView,
  revokeShareLink,
  verifyKhataChain,
} from "@/lib/proof";
import { createTestDb } from "./test-db";

let db: PrismaClient;

beforeAll(() => {
  db = createTestDb();
});

afterAll(async () => {
  await db?.$disconnect();
});

describe("Phase 4B proof & share links (real TEST_DATABASE_URL)", () => {
  const tag = Date.now().toString().slice(-6);
  const empAPhone = `0174${tag}1`.slice(0, 11);
  const empBPhone = `0175${tag}2`.slice(0, 11);
  const workerPhone = `0184${tag}3`.slice(0, 11);
  const now = new Date("2026-12-30T15:00:00.000Z");

  it("detects direct DB tampering, hides phone numbers, isolates share links, and blocks revoked/expired links", async () => {
    const empA = (
      await registerEmployer(
        db,
        { name: "মালিক প্রুফ এ", phone: empAPhone, password: "Password#A1" },
        `p-${tag}-a`,
        now,
      )
    ).user;
    const empB = (
      await registerEmployer(
        db,
        { name: "মালিক প্রুফ বি", phone: empBPhone, password: "Password#B1" },
        `p-${tag}-b`,
        now,
      )
    ).user;

    const added = await addWorkerOrLink(
      db,
      empA,
      { name: "শ্রমিক প্রুফ", phone: workerPhone, dailyRate: "600" },
      now,
    );
    const worker = (
      await activateWorker(
        db,
        { phone: workerPhone, code: added.activationCode!, password: "WorkerPass#1", pin: "2468" },
        `p-${tag}-w`,
        new Date(now.getTime() + 1000),
      )
    ).user;

    const d1 = await createWorkDay(
      db,
      empA,
      { khataId: added.khataId, workDate: "2026-12-29" },
      new Date(now.getTime() + 2000),
    );
    await confirmRecord(
      db,
      worker,
      { khataId: added.khataId, recordType: "WORK_DAY", recordId: d1.id },
      new Date(now.getTime() + 3000),
    );

    // Other employer cannot create share link for EmpA's khata
    await expect(
      createShareLink(db, empB, added.khataId, new Date(now.getTime() + 4000)),
    ).rejects.toThrowError(/প্রবেশাধিকার/);

    // EmpA creates share link
    const link = await createShareLink(db, empA, added.khataId, new Date(now.getTime() + 5000));

    // Other employer cannot revoke EmpA's share link
    await expect(
      revokeShareLink(db, empB, added.khataId, link.id, new Date(now.getTime() + 6000)),
    ).rejects.toThrowError(/প্রবেশাধিকার/);

    // Public view works and contains NO phone numbers
    const pub = await getPublicShareView(db, link.token, `pub-${tag}`, new Date(now.getTime() + 7000));
    expect(pub).not.toBeNull();
    const serialized = JSON.stringify(pub);
    expect(serialized).not.toContain(empAPhone);
    expect(serialized).not.toContain(workerPhone);
    expect(pub!.chainCheck.valid).toBe(true);

    // Printed code check matches latest code
    const codeCheck = await checkPrintedCodeOnShare(
      db,
      { token: link.token, code: pub!.chainCheck.latestCode!.slice(0, 16) },
      `chk-${tag}`,
      new Date(now.getTime() + 8000),
    );
    expect(codeCheck.found).toBe(true);
    expect(codeCheck.isLatest).toBe(true);

    // Expired link shows nothing
    const expired = await getPublicShareView(
      db,
      link.token,
      `exp-${tag}`,
      new Date(now.getTime() + 95 * 24 * 60 * 60 * 1000),
    );
    expect(expired).toBeNull();

    // Tamper directly in test DB -> chain check MUST fail
    await db.workDay.update({ where: { id: d1.id }, data: { amountPaisa: 10000 } });
    const afterTamper = await verifyKhataChain(db, added.khataId);
    expect(afterTamper.valid).toBe(false);

    // Revoke link -> shows nothing
    await revokeShareLink(db, empA, added.khataId, link.id, new Date(now.getTime() + 9000));
    const afterRevoke = await getPublicShareView(
      db,
      link.token,
      `rev-${tag}`,
      new Date(now.getTime() + 10000),
    );
    expect(afterRevoke).toBeNull();
  });
});
