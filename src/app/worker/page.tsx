import { Suspense } from "react";
import Link from "next/link";
import { respondKhataLinkAction } from "@/app/actions/khata";
import { RecordConfirmButton } from "@/components/khata-forms";
import { DisputeForm } from "@/components/phase4-forms";
import { SessionBar } from "@/components/session-bar";
import { TwoMarks } from "@/components/two-marks";
import { prisma } from "@/lib/db";
import { formatBalanceLabel, formatBanglaDate, formatTakaAbs } from "@/lib/format";
import { getTwoMarks } from "@/lib/khata";
import { computeKhataTotals } from "@/lib/ledger-math";
import { requirePageUser } from "@/lib/session-cookie";

async function WorkerContent() {
  const user = await requirePageUser(["WORKER"]);
  const khatas = await prisma.khata.findMany({
    where: {
      workerId: user.id,
      isDemo: user.isDemo,
    },
    include: {
      employer: { select: { id: true, name: true } },
      workDays: {
        where: { status: { in: ["CONFIRMED", "PENDING"] } },
        select: {
          id: true,
          workDate: true,
          amountPaisa: true,
          note: true,
          status: true,
          createdById: true,
          isCorrection: true,
        },
        orderBy: { workDate: "desc" },
      },
      payments: {
        where: { status: { in: ["CONFIRMED", "PENDING"] } },
        select: {
          id: true,
          paymentDate: true,
          amountPaisa: true,
          note: true,
          status: true,
          createdById: true,
          isCorrection: true,
        },
        orderBy: { paymentDate: "desc" },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const pendingLinks = khatas.filter((k) => k.status === "PENDING_LINK");
  const activeKhatas = khatas.filter((k) => k.status === "ACTIVE");

  let totalBalancePaisa = 0;
  let totalPendingWagesPaisa = 0;
  let totalPendingPaymentsPaisa = 0;

  const waitingForWorker: Array<{
    khataId: string;
    employerId: string;
    employerName: string;
    recordType: "WORK_DAY" | "PAYMENT";
    recordId: string;
    date: Date;
    amountPaisa: number;
    note: string | null;
    createdById: string;
  }> = [];

  for (const k of activeKhatas) {
    const totals = computeKhataTotals(k.workDays, k.payments);
    totalBalancePaisa += totals.balancePaisa;
    totalPendingWagesPaisa += totals.pendingWagesPaisa;
    totalPendingPaymentsPaisa += totals.pendingPaymentsPaisa;

    for (const wd of k.workDays) {
      if (wd.status === "PENDING" && wd.createdById !== user.id) {
        waitingForWorker.push({
          khataId: k.id,
          employerId: k.employerId,
          employerName: k.employer.name,
          recordType: "WORK_DAY",
          recordId: wd.id,
          date: wd.workDate,
          amountPaisa: wd.amountPaisa,
          note: wd.note,
          createdById: wd.createdById,
        });
      }
    }

    for (const pay of k.payments) {
      if (pay.status === "PENDING" && pay.createdById !== user.id) {
        waitingForWorker.push({
          khataId: k.id,
          employerId: k.employerId,
          employerName: k.employer.name,
          recordType: "PAYMENT",
          recordId: pay.id,
          date: pay.paymentDate,
          amountPaisa: pay.amountPaisa,
          note: pay.note,
          createdById: pay.createdById,
        });
      }
    }
  }

  waitingForWorker.sort((a, b) => b.date.getTime() - a.date.getTime());
  const totalBalance = formatBalanceLabel(totalBalancePaisa);

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <SessionBar user={user} />

      {/* Worker home hero: large amount owed */}
      <section className="khata-rule py-6" aria-label="মোট পাওনা">
        <p className="text-base font-medium text-ink-soft">মোট {totalBalance.label}</p>
        <p className="mt-1 text-[52px] leading-tight font-bold text-ink">
          {totalBalance.amountText}
        </p>
        {(totalPendingWagesPaisa > 0 || totalPendingPaymentsPaisa > 0) && (
          <p className="mt-2 text-sm text-ink-soft">
            অপেক্ষমাণ হাজিরা: {formatTakaAbs(totalPendingWagesPaisa)} · অপেক্ষমাণ পরিশোধ:{" "}
            {formatTakaAbs(totalPendingPaymentsPaisa)}
          </p>
        )}
      </section>

      {/* Pending employer link requests */}
      {pendingLinks.length > 0 && (
        <section className="khata-rule py-5">
          <h2 className="text-lg font-bold text-ink">নতুন মালিকের অনুরোধ</h2>
          <ul className="mt-3 space-y-4">
            {pendingLinks.map((k) => (
              <li key={k.id} className="border border-ink-soft p-4">
                <p className="font-semibold text-ink">{k.employer.name}</p>
                <p className="text-sm text-ink-soft">
                  প্রস্তাবিত দৈনিক মজুরি: {formatTakaAbs(k.dailyRatePaisa)}
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <form action={respondKhataLinkAction} className="flex-1">
                    <input type="hidden" name="khataId" value={k.id} />
                    <input type="hidden" name="decision" value="ACCEPT" />
                    <button
                      type="submit"
                      className="min-h-[48px] w-full bg-accent-red px-4 font-semibold text-paper"
                    >
                      গ্রহণ করুন
                    </button>
                  </form>
                  <form action={respondKhataLinkAction} className="flex-1">
                    <input type="hidden" name="khataId" value={k.id} />
                    <input type="hidden" name="decision" value="REJECT" />
                    <button
                      type="submit"
                      className="min-h-[48px] w-full border border-ink-soft px-4 font-medium text-ink"
                    >
                      বাতিল করুন
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Records waiting for worker confirmation */}
      <section className="khata-rule py-6">
        <h2 className="text-xl font-bold text-ink">আপনার নিশ্চিত করার অপেক্ষায়</h2>
        {waitingForWorker.length === 0 ? (
          <p className="mt-3 text-ink-soft">এখন কোনো বাকি রেকর্ড নেই।</p>
        ) : (
          <ul className="mt-3">
            {waitingForWorker.map((item) => {
              const marks = getTwoMarks({
                status: "PENDING",
                createdById: item.createdById,
                employerId: item.employerId,
                workerId: user.id,
              });
              return (
                <li key={item.recordId} className="khata-rule space-y-3 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-lg font-bold text-ink">
                      {item.recordType === "WORK_DAY" ? "হাজিরা" : "পরিশোধ"} ·{" "}
                      {formatTakaAbs(item.amountPaisa)}
                    </p>
                    <p className="text-sm text-ink-soft">{formatBanglaDate(item.date)}</p>
                  </div>
                  <p className="text-sm text-ink">
                    {item.employerName}
                    {item.note ? ` · ${item.note}` : ""}
                  </p>
                  <TwoMarks employer={marks.employer} worker={marks.worker} />
                  <div className="flex flex-col gap-2 pt-1">
                    <RecordConfirmButton
                      khataId={item.khataId}
                      recordType={item.recordType}
                      recordId={item.recordId}
                      label="ঠিক আছে, নিশ্চিত করুন"
                    />
                    <DisputeForm
                      khataId={item.khataId}
                      recordType={item.recordType}
                      recordId={item.recordId}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Active khatas */}
      <section className="py-6">
        <h2 className="text-xl font-bold text-ink">আমার খাতাগুলো</h2>
        {activeKhatas.length === 0 ? (
          <p className="mt-3 text-ink-soft">
            এখনো কোনো মালিকের সাথে আপনার খাতা যুক্ত হয়নি।
          </p>
        ) : (
          <ul className="mt-3">
            {activeKhatas.map((k) => {
              const t = computeKhataTotals(k.workDays, k.payments);
              const bal = formatBalanceLabel(t.balancePaisa);
              return (
                <li key={k.id} className="khata-rule py-4">
                  <Link
                    href={`/worker/khatas/${k.id}`}
                    className="block min-h-[48px] hover:opacity-85"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-lg font-semibold text-ink">{k.employer.name}</p>
                      <p className="font-bold text-ink">
                        {bal.label}: {bal.amountText}
                      </p>
                    </div>
                    <p className="text-sm text-ink-soft">
                      দৈনিক মজুরি: {formatTakaAbs(k.dailyRatePaisa)}
                    </p>
                    <p className="mt-1 text-sm font-medium text-accent-red underline underline-offset-4">
                      মাসের হাজিরা ও হিসাব দেখুন
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

export default function WorkerPage() {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">লোড হচ্ছে...</p>}>
      <WorkerContent />
    </Suspense>
  );
}
