import type { Prisma } from "@prisma/client";
import { computeAuditHash } from "./crypto";

export const KHATA_GENESIS_PREV_HASH = "GENESIS";

/**
 * Appends an audit row to a khata's hash chain inside an open Prisma transaction.
 * Because (khataId, prevHash) has a unique constraint, concurrent writes cannot fork the chain.
 */
export async function appendKhataAudit(
  tx: Prisma.TransactionClient,
  params: {
    khataId: string;
    actorId: string;
    action: string;
    entityType: string;
    entityId: string;
    payload: Record<string, unknown>;
    now: Date;
  },
) {
  const last = await tx.auditLog.findFirst({
    where: { khataId: params.khataId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { entryHash: true },
  });

  const prevHash = last?.entryHash ?? KHATA_GENESIS_PREV_HASH;
  const payloadJson = JSON.stringify(params.payload);
  const entryHash = computeAuditHash({
    khataId: params.khataId,
    actorId: params.actorId,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    payloadJson,
    prevHash,
    createdAtIso: params.now.toISOString(),
  });

  return tx.auditLog.create({
    data: {
      khataId: params.khataId,
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      payloadJson,
      prevHash,
      entryHash,
      createdAt: params.now,
    },
  });
}

/**
 * Verifies a sequential list of audit rows (ordered oldest -> newest) for a single khata.
 */
export function verifyAuditChainRows(
  rows: ReadonlyArray<{
    khataId: string | null;
    actorId: string;
    action: string;
    entityType: string;
    entityId: string;
    payloadJson: string;
    prevHash: string | null;
    entryHash: string;
    createdAt: Date;
  }>,
): { valid: boolean; brokenAtIndex: number | null } {
  let expectedPrev = KHATA_GENESIS_PREV_HASH;

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.prevHash !== expectedPrev) {
      return { valid: false, brokenAtIndex: i };
    }
    const recomputed = computeAuditHash({
      khataId: row.khataId,
      actorId: row.actorId,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      payloadJson: row.payloadJson,
      prevHash: row.prevHash,
      createdAtIso: row.createdAt.toISOString(),
    });
    if (recomputed !== row.entryHash) {
      return { valid: false, brokenAtIndex: i };
    }
    expectedPrev = row.entryHash;
  }

  return { valid: true, brokenAtIndex: null };
}
