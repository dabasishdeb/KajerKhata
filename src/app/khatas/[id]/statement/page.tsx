import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/phase4-forms";
import { TwoMarks } from "@/components/two-marks";
import { prisma } from "@/lib/db";
import { toBanglaDigits } from "@/lib/digits";
import {
  formatBalanceLabel,
  formatBanglaDate,
  formatBanglaDateTime,
  formatTakaAbs,
} from "@/lib/format";
import { getKhataTotals, getTwoMarks } from "@/lib/khata";
import { PROOF_LIMITATION_TEXT, verifyKhataChain } from "@/lib/proof";
import { requirePageUser } from "@/lib/session-cookie";

const STATUS_TEXT = {
  PENDING: "বাকি",
  CONFIRMED: "নিশ্চিত",
  DISPUTED: "আপত্তি",
  REJECTED: "প্রত্যাখ্যাত",
  CANCELLED: "বাতিল",
} as const;

async function StatementContent({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser(["EMPLOYER", "WORKER"]);
  const { id } = await params;

  const khata = await prisma.khata.findUnique({
    where: { id },
    include: {
      employer: { select: { id: true, name: true } },
      worker: { select: { id: true, name: true } },
    },
  });

  if (!khata || khata.isDemo !== user.isDemo) {
    notFound();
  }

  const isOwner =
    (user.role === "EMPLOYER" && khata.employerId === user.id) ||
    (user.role === "WORKER" && khata.workerId === user.id);
  if (!isOwner) {
    notFound();
  }

  const [totals, workDays, payments, chainCheck] = await Promise.all([
    getKhataTotals(prisma, khata.id),
    prisma.workDay.findMany({
      where: { khataId: khata.id },
      orderBy: [{ workDate: "asc" }, { createdAt: "asc" }],
    }),
    prisma.payment.findMany({
      where: { khataId: khata.id },
      orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }],
    }),
    verifyKhataChain(prisma, khata.id),
  ]);

  const backHref =
    user.role === "EMPLOYER"
      ? `/employer/khatas/${khata.id}`
      : `/worker/khatas/${khata.id}`;
  const bal = formatBalanceLabel(totals.balancePaisa);

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <div className="no-print khata-rule flex flex-wrap items-center justify-between gap-3 pb-4">
        <Link
          href={backHref}
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          ← খাতায় ফিরে যান
        </Link>
        <PrintButton />
      </div>

      <header className="khata-rule py-4">
        <p className="text-sm font-medium text-accent-red">কাজের খাতা · হিসাব বিবরণী</p>
        <h1 className="mt-1 text-2xl font-bold text-ink">
          {khata.employer.name} ↔ {khata.worker.name}
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          দৈনিক মজুরি: {formatTakaAbs(khata.dailyRatePaisa)} · বিবরণী তৈরি:{" "}
          {formatBanglaDateTime(new Date())}
        </p>
      </header>

      <section className="khata-rule py-4">
        <p className="text-sm font-medium text-ink-soft">{bal.label}</p>
        <p className="text-[40px] leading-tight font-bold text-ink">{bal.amountText}</p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-ink-soft">নিশ্চিত মজুরি</dt>
            <dd className="font-semibold text-ink">
              {formatTakaAbs(totals.confirmedWagesPaisa)} ({toBanglaDigits(totals.confirmedWorkDayCount)} দিন)
            </dd>
          </div>
          <div>
            <dt className="text-ink-soft">নিশ্চিত পরিশোধ</dt>
            <dd className="font-semibold text-ink">
              {formatTakaAbs(totals.confirmedPaymentsPaisa)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-soft">অপেক্ষমাণ মজুরি</dt>
            <dd className="text-ink-soft">{formatTakaAbs(totals.pendingWagesPaisa)}</dd>
          </div>
          <div>
            <dt className="text-ink-soft">অপেক্ষমাণ পরিশোধ</dt>
            <dd className="text-ink-soft">{formatTakaAbs(totals.pendingPaymentsPaisa)}</dd>
          </div>
        </dl>
      </section>

      <section className="khata-rule py-4">
        <h2 className="mb-2 text-lg font-bold text-ink">হাজিরার বিবরণ</h2>
        {workDays.length === 0 ? (
          <p className="text-sm text-ink-soft">কোনো হাজিরা রেকর্ড নেই।</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {workDays.map((wd) => {
              const marks = getTwoMarks({
                status: wd.status,
                createdById: wd.createdById,
                employerId: khata.employerId,
                workerId: khata.workerId,
              });
              const amountText = wd.amountPaisa < 0
                ? `সমন্বয় (কম): ${formatTakaAbs(wd.amountPaisa)}`
                : formatTakaAbs(wd.amountPaisa);
              return (
                <li key={wd.id} className="khata-rule flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium text-ink">
                      {formatBanglaDate(wd.workDate)}
                      {wd.isCorrection ? " (সংশোধন রেকর্ড)" : ""} · {STATUS_TEXT[wd.status]}
                    </p>
                    {wd.note && <p className="text-xs text-ink-soft">{wd.note}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-semibold text-ink">{amountText}</span>
                    <TwoMarks employer={marks.employer} worker={marks.worker} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="khata-rule py-4">
        <h2 className="mb-2 text-lg font-bold text-ink">পরিশোধের বিবরণ</h2>
        {payments.length === 0 ? (
          <p className="text-sm text-ink-soft">কোনো পরিশোধ রেকর্ড নেই।</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {payments.map((pay) => {
              const marks = getTwoMarks({
                status: pay.status,
                createdById: pay.createdById,
                employerId: khata.employerId,
                workerId: khata.workerId,
              });
              const amountText = pay.amountPaisa < 0
                ? `সমন্বয় (কম): ${formatTakaAbs(pay.amountPaisa)}`
                : formatTakaAbs(pay.amountPaisa);
              return (
                <li key={pay.id} className="khata-rule flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium text-ink">
                      {formatBanglaDate(pay.paymentDate)}
                      {pay.isCorrection ? " (সংশোধন রেকর্ড)" : ""} · {STATUS_TEXT[pay.status]}
                    </p>
                    {pay.note && <p className="text-xs text-ink-soft">{pay.note}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-semibold text-ink">{amountText}</span>
                    <TwoMarks employer={marks.employer} worker={marks.worker} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <footer className="space-y-2 py-4 text-xs text-ink-soft">
        <p className="font-medium text-ink">
          চেইন যাচাই:{" "}
          {chainCheck.valid
            ? "সব রেকর্ড ও অডিট চেইন ঠিক আছে"
            : `সতর্কতা — ${chainCheck.reason ?? "অমিল পাওয়া গেছে"}`}
        </p>
        {chainCheck.latestCode && (
          <p className="break-all font-mono text-[11px] text-ink">
            সর্বশেষ চেইন কোড: {chainCheck.latestCode}
          </p>
        )}
        <p>{PROOF_LIMITATION_TEXT}</p>
        <p>
          SMS যাচাইকরণ ছাড়া মোবাইল নম্বরের মালিকানা প্রমাণ করা যায় না।
        </p>
      </footer>
    </main>
  );
}

export default function StatementPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">বিবরণী তৈরি হচ্ছে...</p>}>
      <StatementContent params={params} />
    </Suspense>
  );
}
