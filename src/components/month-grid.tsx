import Link from "next/link";
import { toBanglaDigits } from "@/lib/digits";
import { formatMonthYear, monthDateRange, shiftMonth } from "@/lib/format";
import { CompactMarkDot, type MarkState } from "./two-marks";

const WEEKDAYS = ["রবি", "সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি"];

export interface MonthDayCellData {
  dateKey: string;
  employerMark: MarkState;
  workerMark: MarkState;
  statusLabel: string;
}

export function MonthGrid({
  basePath,
  year,
  month,
  selectedDay,
  daysByKey,
}: {
  basePath: string;
  year: number;
  month: number;
  selectedDay?: string;
  daysByKey: Map<string, MonthDayCellData>;
}) {
  const { daysInMonth, firstDayOfWeek } = monthDateRange(year, month);
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);

  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDayOfWeek; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);

  return (
    <section aria-label="মাসের হাজিরা গ্রিড" className="khata-rule py-5">
      <div className="flex items-center justify-between gap-2 pb-3">
        <Link
          href={`${basePath}?month=${prev.key}`}
          className="inline-flex min-h-[48px] items-center border border-ink-soft px-3 text-sm font-medium text-ink"
          aria-label="আগের মাস"
        >
          ←
        </Link>
        <h2 className="text-lg font-bold text-ink">{formatMonthYear(year, month)}</h2>
        <Link
          href={`${basePath}?month=${next.key}`}
          className="inline-flex min-h-[48px] items-center border border-ink-soft px-3 text-sm font-medium text-ink"
          aria-label="পরের মাস"
        >
          →
        </Link>
      </div>

      {/* Seven columns designed to fit cleanly inside 360px */}
      <div className="grid grid-cols-7 border-t border-l border-rule text-center">
        {WEEKDAYS.map((wd) => (
          <div
            key={wd}
            className="border-r border-b border-rule py-1.5 text-xs font-semibold text-ink-soft"
          >
            {wd}
          </div>
        ))}

        {cells.map((day, idx) => {
          if (day === null) {
            return (
              <div
                key={`empty-${idx}`}
                className="min-h-[48px] border-r border-b border-rule bg-paper"
              />
            );
          }

          const dateKey = `${monthKey}-${String(day).padStart(2, "0")}`;
          const info = daysByKey.get(dateKey);
          const isSelected = selectedDay === dateKey;

          if (!info) {
            return (
              <div
                key={dateKey}
                className="flex min-h-[48px] flex-col items-center justify-center border-r border-b border-rule p-1 text-xs text-ink-soft"
              >
                <span>{toBanglaDigits(day)}</span>
              </div>
            );
          }

          return (
            <Link
              key={dateKey}
              href={`${basePath}?month=${monthKey}&day=${dateKey}`}
              aria-label={`${toBanglaDigits(day)} তারিখ: ${info.statusLabel}`}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-1 border-r border-b p-1 text-xs ${
                isSelected
                  ? "border-accent-red outline-2 outline-accent-red"
                  : "border-rule hover:border-ink"
              }`}
            >
              <span className="font-semibold text-ink">{toBanglaDigits(day)}</span>
              <span className="flex items-center gap-0.5">
                <CompactMarkDot state={info.employerMark} who="মালিক" />
                <CompactMarkDot state={info.workerMark} who="শ্রমিক" />
              </span>
            </Link>
          );
        })}
      </div>

      {/* Legend: shape + text, never colour alone */}
      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          <CompactMarkDot state="CONFIRMED" who="নিশ্চিত" />
          <span>নিশ্চিত (মালিক / শ্রমিক)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CompactMarkDot state="PENDING" who="বাকি" />
          <span>বাকি</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CompactMarkDot state="DISPUTED" who="আপত্তি" />
          <span>আপত্তি</span>
        </span>
      </div>
    </section>
  );
}
