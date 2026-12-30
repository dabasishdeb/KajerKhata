import type { RecordStatus } from "@prisma/client";

export interface LedgerAmountRow {
  amountPaisa: number;
  status: RecordStatus;
  isCorrection?: boolean;
}

export interface KhataTotals {
  confirmedWagesPaisa: number;
  confirmedPaymentsPaisa: number;
  pendingWagesPaisa: number;
  pendingPaymentsPaisa: number;
  balancePaisa: number;
  confirmedWorkDayCount: number;
  pendingWorkDayCount: number;
}

/**
 * Pure balance calculation (Rule 4):
 * balance = confirmed wages (including corrections) - confirmed payments (including corrections).
 * Pending totals are calculated and returned separately.
 */
export function computeKhataTotals(
  workDays: readonly LedgerAmountRow[],
  payments: readonly LedgerAmountRow[],
): KhataTotals {
  let confirmedWagesPaisa = 0;
  let pendingWagesPaisa = 0;
  let confirmedWorkDayCount = 0;
  let pendingWorkDayCount = 0;

  for (const w of workDays) {
    if (w.status === "CONFIRMED") {
      confirmedWagesPaisa += w.amountPaisa;
      if (!w.isCorrection) confirmedWorkDayCount += 1;
    } else if (w.status === "PENDING") {
      pendingWagesPaisa += w.amountPaisa;
      if (!w.isCorrection) pendingWorkDayCount += 1;
    }
  }

  let confirmedPaymentsPaisa = 0;
  let pendingPaymentsPaisa = 0;

  for (const p of payments) {
    if (p.status === "CONFIRMED") {
      confirmedPaymentsPaisa += p.amountPaisa;
    } else if (p.status === "PENDING") {
      pendingPaymentsPaisa += p.amountPaisa;
    }
  }

  return {
    confirmedWagesPaisa,
    confirmedPaymentsPaisa,
    pendingWagesPaisa,
    pendingPaymentsPaisa,
    balancePaisa: confirmedWagesPaisa - confirmedPaymentsPaisa,
    confirmedWorkDayCount,
    pendingWorkDayCount,
  };
}
