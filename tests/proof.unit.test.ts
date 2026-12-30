import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { KHATA_GENESIS_PREV_HASH } from "@/lib/audit-chain";
import type { SessionUser } from "@/lib/auth";
import { computeAuditHash } from "@/lib/crypto";
import {
  createShareLink,
  generateShareToken,
  revokeShareLink,
  verifyKhataIntegrityFromRows,
} from "@/lib/proof";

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

function buildAuditChain() {
  const t1 = new Date("2026-12-30T10:00:00.000Z");
  const t2 = new Date("2026-12-30T10:05:00.000Z");
  const payload1 = JSON.stringify({ workDate: "2026-12-30", amountPaisa: 60000, note: null });
  const h1 = computeAuditHash({
    khataId: "k1",
    actorId: "emp1",
    action: "WORK_DAY_CREATED",
    entityType: "WorkDay",
    entityId: "wd1",
    payloadJson: payload1,
    prevHash: KHATA_GENESIS_PREV_HASH,
    createdAtIso: t1.toISOString(),
  });
  const payload2 = JSON.stringify({ method: "OWN_DEVICE", amountPaisa: 60000 });
  const h2 = computeAuditHash({
    khataId: "k1",
    actorId: "w1",
    action: "WORK_DAY_CONFIRMED",
    entityType: "WorkDay",
    entityId: "wd1",
    payloadJson: payload2,
    prevHash: h1,
    createdAtIso: t2.toISOString(),
  });

  return [
    {
      khataId: "k1",
      actorId: "emp1",
      action: "WORK_DAY_CREATED",
      entityType: "WorkDay",
      entityId: "wd1",
      payloadJson: payload1,
      prevHash: KHATA_GENESIS_PREV_HASH,
      entryHash: h1,
      createdAt: t1,
    },
    {
      khataId: "k1",
      actorId: "w1",
      action: "WORK_DAY_CONFIRMED",
      entityType: "WorkDay",
      entityId: "wd1",
      payloadJson: payload2,
      prevHash: h1,
      entryHash: h2,
      createdAt: t2,
    },
  ];
}

describe("Phase 4B proof integrity check", () => {
  it("passes when audit chain and current records match", () => {
    const auditRows = buildAuditChain();
    const res = verifyKhataIntegrityFromRows({
      auditRows,
      workDays: [{ id: "wd1", amountPaisa: 60000, status: "CONFIRMED", isCorrection: false }],
      payments: [],
    });
    expect(res.valid).toBe(true);
    expect(res.latestCode).toBe(auditRows[1].entryHash);
    expect(res.entryCount).toBe(2);
  });

  it("fails when a WorkDay amount or status is silently altered in DB", () => {
    const auditRows = buildAuditChain();

    const alteredAmount = verifyKhataIntegrityFromRows({
      auditRows,
      workDays: [{ id: "wd1", amountPaisa: 10000, status: "CONFIRMED", isCorrection: false }],
      payments: [],
    });
    expect(alteredAmount.valid).toBe(false);

    const alteredStatus = verifyKhataIntegrityFromRows({
      auditRows,
      workDays: [{ id: "wd1", amountPaisa: 60000, status: "CANCELLED", isCorrection: false }],
      payments: [],
    });
    expect(alteredStatus.valid).toBe(false);
  });

  it("generates share tokens with at least 128 bits of entropy", () => {
    const t1 = generateShareToken();
    const t2 = generateShareToken();
    // 24 random bytes in base64url = 32 chars (192 bits)
    expect(t1.length).toBeGreaterThanOrEqual(32);
    expect(t1).not.toBe(t2);
  });

  it("blocks admins from creating or revoking share links", async () => {
    const admin = makeUser({ role: "ADMIN" });
    const unusedDb = {} as PrismaClient;

    await expect(createShareLink(unusedDb, admin, "k1", new Date())).rejects.toThrowError(
      /অনুমতি/,
    );
    await expect(
      revokeShareLink(unusedDb, admin, "k1", "l1", new Date()),
    ).rejects.toThrowError(/অনুমতি/);
  });
});
