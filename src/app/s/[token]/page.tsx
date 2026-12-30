import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { VerifyPrintedCodeForm } from "@/components/proof-components";
import { TwoMarks } from "@/components/two-marks";
import { prisma } from "@/lib/db";
import { toBanglaDigits } from "@/lib/digits";
import {
  formatBalanceLabel,
  formatBanglaDate,
  formatBanglaDateTime,
  formatTakaAbs,
} from "@/lib/format";
import { getTwoMarks } from "@/lib/khata";
import { getPublicShareView, PROOF_LIMITATION_TEXT } from "@/lib/proof";
import { getClientIp } from "@/lib/session-cookie";

const STATUS_TEXT = {
  PENDING: "বাকি",
  CONFIRMED: "নিশ্চিত",
  DISPUTED: "আপত্তি",
  REJECTED: "প্রত্যাখ্যাত",
  CANCELLED: "বাতিল",
} as const;

async function PublicShareContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;
  const ip = await getClientIp();

  let view = null;
  let rateLimited = false;
  try {
    view = await getPublicShareView(prisma, token, ip, new Date());
  } catch {
    rateLimited = true;
  }

  if (rateLimited) {
    return (
      <main className="khata-margin pl-4 sm:pl-6">
        <h1 className="text-2xl font-bold text-ink">অনেকবার চেষ্টা করা হয়েছে</h1>
        <p className="mt-2 text-ink-soft">
          কিছুক্ষণ পর আবার চেষ্টা করুন।
        </p>
      </main>
    );
  }

  if (!view) {
    return (
      <main className="khata-margin pl-4 sm:pl-6">
        <h1 className="text-2xl font-bold text-ink">লিংকটি পাওয়া যায়নি</h1>
        <p className="mt-2 text-ink-soft">
          এই শেয়ার লিংকটি বাতিল করা হয়েছে, মেয়াদ শেষ হয়ে গেছে, অথবা লিংকটি সঠিক নয়।
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-[48px] items-center text-accent-red underline underline-offset-4"
        >
          মূল পাতায় যান
        </Link>
      </main>
    );
  }

  const bal = formatBalanceLabel(view.totals.balancePaisa);

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <header className="khata-rule pb-4">
        <p className="text-sm font-medium text-accent-red">
          কাজের খাতা · যাচাইযোগ্য বিবরণী (শুধু পড়ার জন্য)
        </p>
        <h1 className="mt-1 text-2xl font-bold text-ink">
          {view.khata.employer.name} ↔ {view.khata.worker.name}
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          দৈনিক মজুরি: {formatTakaAbs(view.khata.dailyRatePaisa)} · লিংকের মেয়াদ:{" "}
          {formatBanglaDateTime(view.expiresAt)}
        </p>
      </header>

      <section className="khata-rule py-5">
        <p className="text-sm font-medium text-ink-soft">{bal.label}</p>
        <p className="text-[44px] leading-tight font-bold text-ink">{bal.amountText}</p>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-ink-soft">নিশ্চিত মজুরি</dt>
            <dd className="font-semibold text-ink">
              {formatTakaAbs(view.totals.confirmedWagesPaisa)} (
              {toBanglaDigits(view.totals.confirmedWorkDayCount)} দিন)
            </dd>
          </div>
          <div>
            <dt className="text-ink-soft">নিশ্চিত পরিশোধ</dt>
            <dd className="font-semibold text-ink">
              {formatTakaAbs(view.totals.confirmedPaymentsPaisa)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-soft">অপেক্ষমাণ মজুরি</dt>
            <dd className="text-ink-soft">
              {formatTakaAbs(view.totals.pendingWagesPaisa)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-soft">অপেক্ষমাণ পরিশোধ</dt>
            <dd className="text-ink-soft">
              {formatTakaAbs(view.totals.pendingPaymentsPaisa)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="khata-rule py-5">
        <h2 className="text-lg font-bold text-ink">চেইন যাচাই</h2>
        <p
          className={`mt-2 border-l-2 pl-3 text-sm font-medium ${
            view.chainCheck.valid
              ? "border-ink text-ink"
              : "border-accent-red text-accent-red"
          }`}
        >
          {view.chainCheck.valid
            ? "এই খাতার রেকর্ড ও অডিট চেইন ঠিক আছে।"
            : `সতর্কতা: ${view.chainCheck.reason ?? "চেইনে অমিল পাওয়া গেছে।"}`}
        </p>
        <div className="mt-4">
          <VerifyPrintedCodeForm token={token} />
        </div>
        <p className="mt-3 text-xs text-ink-soft">{PROOF_LIMITATION_TEXT}</p>
      </section>

      <section className="khata-rule py-5">
        <h2 className="mb-2 text-lg font-bold text-ink">হাজিরার তালিকা</h2>
        {view.workDays.length === 0 ? (
          <p className="text-sm text-ink-soft">কোনো হাজিরা রেকর্ড নেই।</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {view.workDays.map((wd) => {
              const marks = getTwoMarks({
                status: wd.status,
                createdById: wd.createdById,
                employerId: view.khata.employerId,
                workerId: view.khata.workerId,
              });
              const amt =
                wd.amountPaisa < 0
                  ? `সমন্বয় (কম): ${formatTakaAbs(wd.amountPaisa)}`
                  : formatTakaAbs(wd.amountPaisa);
              return (
                <li
                  key={wd.id}
                  className="khata-rule flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div>
                    <p className="font-medium text-ink">
                      {formatBanglaDate(wd.workDate)}
                      {wd.isCorrection ? " (সংশোধন রেকর্ড)" : ""} ·{" "}
                      {STATUS_TEXT[wd.status]}
                    </p>
                    {wd.note && <p className="text-xs text-ink-soft">{wd.note}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-semibold text-ink">{amt}</span>
                    <TwoMarks employer={marks.employer} worker={marks.worker} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="py-5">
        <h2 className="mb-2 text-lg font-bold text-ink">পরিশোধের তালিকা</h2>
        {view.payments.length === 0 ? (
          <p className="text-sm text-ink-soft">কোনো পরিশোধ রেকর্ড নেই।</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {view.payments.map((pay) => {
              const marks = getTwoMarks({
                status: pay.status,
                createdById: pay.createdById,
                employerId: view.khata.employerId,
                workerId: view.khata.workerId,
              });
              const amt =
                pay.amountPaisa < 0
                  ? `সমন্বয় (কম): ${formatTakaAbs(pay.amountPaisa)}`
                  : formatTakaAbs(pay.amountPaisa);
              return (
                <li
                  key={pay.id}
                  className="khata-rule flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div>
                    <p className="font-medium text-ink">
                      {formatBanglaDate(pay.paymentDate)}
                      {pay.isCorrection ? " (সংশোধন রেকর্ড)" : ""} ·{" "}
                      {STATUS_TEXT[pay.status]}
                    </p>
                    {pay.note && <p className="text-xs text-ink-soft">{pay.note}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-semibold text-ink">{amt}</span>
                    <TwoMarks employer={marks.employer} worker={marks.worker} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

export default function PublicSharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">বিবরণী লোড হচ্ছে...</p>}>
      <PublicShareContent params={params} />
    </Suspense>
  );
}
