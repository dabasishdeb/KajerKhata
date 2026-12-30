import { toBanglaDigits, toEnglishDigits } from "./digits";

const DHAKA_TIMEZONE = "Asia/Dhaka";

const takaFormatter = new Intl.NumberFormat("bn-BD", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/**
 * Returns today's calendar date string (YYYY-MM-DD) in Asia/Dhaka.
 */
export function getDhakaDateString(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: DHAKA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string (accepting Bangla or English digits) into a UTC midnight Date
 * suitable for PostgreSQL DATE columns.
 */
export function parseDhakaDateInput(input: string): Date | null {
  const normalized = toEnglishDigits(input).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Formats a Date (from a PostgreSQL @db.Date column) back to YYYY-MM-DD.
 */
export function formatDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Formats a Date in readable Bangla calendar format (e.g., ৩০ ডিসেম্বর ২০২৬).
 */
export function formatBanglaDate(date: Date): string {
  return new Intl.DateTimeFormat("bn-BD", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/**
 * Formats a timestamp in Asia/Dhaka with date and time in Bangla.
 */
export function formatBanglaDateTime(date: Date): string {
  return new Intl.DateTimeFormat("bn-BD", {
    timeZone: DHAKA_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Returns the current year and 1-based month in Asia/Dhaka.
 */
export function getDhakaYearMonth(now: Date): { year: number; month: number } {
  const [y, m] = getDhakaDateString(now).split("-").map(Number);
  return { year: y, month: m };
}

/**
 * Formats integer paisa as Bangla taka string (no minus sign; callers label negatives as অগ্রিম).
 */
export function formatTakaAbs(paisa: number): string {
  const absPaisa = Math.abs(Math.trunc(paisa));
  const taka = absPaisa / 100;
  return `৳${takaFormatter.format(taka)}`;
}

/**
 * Formats integer paisa with explicit label when negative (অগ্রিম).
 */
export function formatBalanceLabel(balancePaisa: number): {
  isAdvance: boolean;
  label: string;
  amountText: string;
} {
  if (balancePaisa < 0) {
    return {
      isAdvance: true,
      label: "অগ্রিম",
      amountText: formatTakaAbs(balancePaisa),
    };
  }
  return {
    isAdvance: false,
    label: "পাওনা",
    amountText: formatTakaAbs(balancePaisa),
  };
}

/**
 * Parses a taka string (accepting Bangla or English digits, optional decimals up to 2 places)
 * into integer paisa. Rejects zero or negative values.
 */
export function parseTakaToPaisa(input: string): number | null {
  const cleaned = toEnglishDigits(input).replace(/[,\s৳]/g, "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const [wholePart, fracPart = ""] = cleaned.split(".");
  const whole = Number(wholePart);
  const frac = Number(fracPart.padEnd(2, "0"));
  const paisa = whole * 100 + frac;

  if (!Number.isSafeInteger(paisa) || paisa <= 0) return null;
  return paisa;
}

export function getBanglaMonthName(month1Based: number): string {
  const d = new Date(Date.UTC(2026, month1Based - 1, 1));
  return new Intl.DateTimeFormat("bn-BD", {
    timeZone: "UTC",
    month: "long",
  }).format(d);
}

export function formatMonthYear(year: number, month1Based: number): string {
  return `${getBanglaMonthName(month1Based)} ${toBanglaDigits(year)}`;
}

export function parseMonthParam(
  raw: string | undefined,
  fallbackNow: Date,
): { year: number; month: number } {
  if (raw) {
    const m = /^(\d{4})-(\d{2})$/.exec(toEnglishDigits(raw).trim());
    if (m) {
      const year = Number(m[1]);
      const month = Number(m[2]);
      if (year >= 2020 && year <= 2100 && month >= 1 && month <= 12) {
        return { year, month };
      }
    }
  }
  return getDhakaYearMonth(fallbackNow);
}

export function shiftMonth(
  year: number,
  month1Based: number,
  delta: number,
): { year: number; month: number; key: string } {
  const d = new Date(Date.UTC(year, month1Based - 1 + delta, 1));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  return { year: y, month: m, key: `${y}-${String(m).padStart(2, "0")}` };
}

export function monthDateRange(year: number, month1Based: number): {
  start: Date;
  endExclusive: Date;
  daysInMonth: number;
  firstDayOfWeek: number;
} {
  const start = new Date(Date.UTC(year, month1Based - 1, 1));
  const endExclusive = new Date(Date.UTC(year, month1Based, 1));
  const daysInMonth = Math.round(
    (endExclusive.getTime() - start.getTime()) / (24 * 60 * 60 * 1000),
  );
  return {
    start,
    endExclusive,
    daysInMonth,
    firstDayOfWeek: start.getUTCDay(), // 0 = Sun
  };
}
