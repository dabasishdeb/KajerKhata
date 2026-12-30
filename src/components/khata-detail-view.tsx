import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AddPaymentForm,
  AddWorkDayForm,
  RecordCancelButton,
  RecordConfirmButton,
  ReissueCodeForm,
  UpdateDailyRateForm,
  WorkerPinConfirmForm,
} from "@/components/khata-forms";
import {
  DisputeForm,
  RequestCorrectionForm,
  WorkerPinDisputeForm,
} from "@/components/phase4-forms";
import { MonthGrid, type MonthDayCellData } from "@/components/month-grid";
import { SessionBar } from "@/components/session-bar";
import { TwoMarks } from "@/components/two-marks";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toBanglaDigits } from "@/lib/digits";
import {
  formatBalanceLabel,
  formatBanglaDate,
  formatBanglaDateTime,
  formatDateKey,
  formatTakaAbs,
  getDhakaDateString,
  monthDateRange,
  parseMonthParam,
} from "@/lib/format";
import { getKhataTotals, getTwoMarks } from "@/lib/khata";

const STATUS_TEXT = {
  PENDING: "বাকি",
  CONFIRMED: "নিশ্চিত",
  DISPUTED: "আপত্তি",
  REJECTED: "প্রত্যাখ্যাত",
  CANCELLED: "বাতিল",
} as const;

const METHOD_TEXT = {
  OWN_DEVICE: "নিজ ডিভাইস",
  EMPLOYER_PIN: "মালিকের ডিভাইসে PIN",
} as const;

function formatSignedAmount(paisa: number): string {
  if (paisa < 0) return `সমন্বয় (কম): ${formatTakaAbs(paisa)}`;
  return formatTakaAbs(paisa);
}

function paisaToPlainTaka(paisa: number): string {
  if (paisa % 100 === 0) return String(paisa / 100);
  return (paisa / 100).toFixed(2).replace(/0$/, "");
}

export async function KhataDetailView({
  user,
  khataId,
  monthParam,
  dayParam,
}: {
  user: SessionUser;
  khataId: string;
  monthParam?: string;
  dayParam?: string;
}) {
  const khata = await prisma.khata.findUnique({
    where: { id: khataId },
    include: {
      employer: { select: { id: true, name: true, isDemo: true } },
      worker: {
        select: {
          id: true,
          name: true,
          phone: true,
          isDemo: true,
          pinHash: true,
          pinLockedUntil: true,
        },
      },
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

  const isEmployer = user.role === "EMPLOYER";
  const backPath = isEmployer ? "/employer" : "/worker";
  const basePath = `${backPath}/khatas/${khata.id}`;
  const now = new Date();
  const todayStr = getDhakaDateString(now);

  if (khata.status !== "ACTIVE") {
    return (
      <main className="khata-margin pl-4 sm:pl-6">
        <SessionBar user={user} />
        <div className="py-6">
          <Link
            href={backPath}
            className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
          >
            খাতার তালিকায় ফিরে যান
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-ink">
            {isEmployer ? "শ্রমিকের সম্মতির অপেক্ষায়" : khata.employer.name}
          </h1>
          <p className="mt-2 text-ink-soft">
            শ্রমিক এই খাতাটি গ্রহণ করার পরেই হাজিরা ও পরিশোধ লেখা যাবে।
          </p>
        </div>
      </main>
    );
  }

  const { year, month } = parseMonthParam(monthParam, now);
  const { start, endExclusive } = monthDateRange(year, month);

  const [totals, monthWorkDays, recentWorkDays, recentPayments, usedActivation] =
    await Promise.all([
      getKhataTotals(prisma, khata.id),
      prisma.workDay.findMany({
        where: {
          khataId: khata.id,
          workDate: { gte: start, lt: endExclusive },
        },
        include: {
          createdBy: { select: { name: true } },
          confirmedBy: { select: { name: true } },
        },
        orderBy: [{ workDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.workDay.findMany({
        where: { khataId: khata.id },
        include: {
          createdBy: { select: { name: true } },
          confirmedBy: { select: { name: true } },
        },
        orderBy: [{ workDate: "desc" }, { createdAt: "desc" }],
        take: 30,
      }),
      prisma.payment.findMany({
        where: { khataId: khata.id },
        include: {
          createdBy: { select: { name: true } },
          confirmedBy: { select: { name: true } },
        },
        orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
        take: 30,
      }),
      prisma.oneTimeCode.findFirst({
        where: {
          userId: khata.workerId,
          purpose: "WORKER_ACTIVATION",
          usedAt: { not: null },
        },
        select: { id: true },
      }),
    ]);

  const balanceInfo = formatBalanceLabel(totals.balancePaisa);
  const workerActivated = usedActivation !== null || khata.worker.pinHash !== null;
  const workerPinLocked = khata.worker.pinLockedUntil !== null;

  // Build month grid map: prefer active/confirmed/disputed record over cancelled for a day
  const daysByKey = new Map<string, MonthDayCellData>();
  const rank = { DISPUTED: 4, CONFIRMED: 3, PENDING: 2, REJECTED: 1, CANCELLED: 0 };
  const rankedByKey = new Map<string, number>();

  for (const wd of monthWorkDays) {
    const key = formatDateKey(wd.workDate);
    const currentRank = rankedByKey.get(key) ?? -1;
    if (rank[wd.status] >= currentRank) {
      rankedByKey.set(key, rank[wd.status]);
      const marks = getTwoMarks({
        status: wd.status,
        createdById: wd.createdById,
        employerId: khata.employerId,
        workerId: khata.workerId,
      });
      daysByKey.set(key, {
        dateKey: key,
        employerMark: marks.employer,
        workerMark: marks.worker,
        statusLabel: STATUS_TEXT[wd.status],
      });
    }
  }

  const selectedDayRecords = dayParam
    ? monthWorkDays.filter((wd) => formatDateKey(wd.workDate) === dayParam)
    : [];

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <SessionBar user={user} />

      <div className="khata-rule py-3">
        <Link
          href={backPath}
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          ← খাতার তালিকায় ফিরে যান
        </Link>
        <h1 className="text-2xl font-bold text-ink">
          {isEmployer ? khata.worker.name : khata.employer.name}
        </h1>
        <p className="text-sm text-ink-soft">
          {isEmployer
            ? `মোবাইল: ${toBanglaDigits(khata.worker.phone)} · দৈনিক মজুরি: ${formatTakaAbs(khata.dailyRatePaisa)}`
            : `দৈনিক মজুরি: ${formatTakaAbs(khata.dailyRatePaisa)}`}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href={`/khatas/${khata.id}/statement`}
            className="inline-flex min-h-[48px] items-center border border-ink-soft px-4 text-sm font-medium text-ink hover:border-ink"
          >
            প্রিন্টযোগ্য বিবরণী দেখুন
          </Link>
          <Link
            href={`/khatas/${khata.id}/share`}
            className="inline-flex min-h-[48px] items-center border border-ink-soft px-4 text-sm font-medium text-ink hover:border-ink"
          >
            চেইন যাচাই ও শেয়ার লিংক
          </Link>
        </div>
      </div>

      {/* Balance summary */}
      <section className="khata-rule py-5" aria-label="হিসাবের সারসংক্ষেপ">
        <p className="text-sm font-medium text-ink-soft">{balanceInfo.label}</p>
        <p className="text-[48px] leading-tight font-bold text-ink">
          {balanceInfo.amountText}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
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
            <dd className="font-semibold text-ink-soft">
              {formatTakaAbs(totals.pendingWagesPaisa)} ({toBanglaDigits(totals.pendingWorkDayCount)} দিন)
            </dd>
          </div>
          <div>
            <dt className="text-ink-soft">অপেক্ষমাণ পরিশোধ</dt>
            <dd className="font-semibold text-ink-soft">
              {formatTakaAbs(totals.pendingPaymentsPaisa)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Month হাজিরা grid */}
      <MonthGrid
        basePath={basePath}
        year={year}
        month={month}
        selectedDay={dayParam}
        daysByKey={daysByKey}
      />

      {/* Selected day detail panel */}
      {dayParam && (
        <section className="khata-rule bg-paper py-5" aria-label="দিনের বিস্তারিত">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-ink">
              তারিখ: {toBanglaDigits(dayParam)}
            </h3>
            <Link
              href={`${basePath}?month=${year}-${String(month).padStart(2, "0")}`}
              className="inline-flex min-h-[48px] items-center text-sm text-accent-red underline"
            >
              বন্ধ করুন
            </Link>
          </div>
          {selectedDayRecords.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">এই তারিখে কোনো হাজিরা নেই।</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {selectedDayRecords.map((wd) => {
                const marks = getTwoMarks({
                  status: wd.status,
                  createdById: wd.createdById,
                  employerId: khata.employerId,
                  workerId: khata.workerId,
                });
                return (
                  <li key={wd.id} className="border-l-2 border-ink pl-3 text-sm">
                    <p className="font-semibold text-ink">
                      {formatSignedAmount(wd.amountPaisa)} · {STATUS_TEXT[wd.status]}
                    </p>
                    {wd.note && <p className="text-ink">{wd.note}</p>}
                    <p className="text-ink-soft">
                      লিখেছেন: {wd.createdBy.name} ({formatBanglaDateTime(wd.createdAt)})
                    </p>
                    {wd.confirmedBy && wd.confirmedAt && (
                      <p className="text-ink-soft">
                        নিশ্চিত করেছেন: {wd.confirmedBy.name} ({formatBanglaDateTime(wd.confirmedAt)})
                        {wd.confirmMethod ? ` · মাধ্যম: ${METHOD_TEXT[wd.confirmMethod]}` : ""}
                      </p>
                    )}
                    <div className="mt-2">
                      <TwoMarks employer={marks.employer} worker={marks.worker} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Add Work Day */}
      <section className="khata-rule py-6">
        <h2 className="mb-3 text-lg font-bold text-ink">নতুন হাজিরা যোগ করুন</h2>
        <AddWorkDayForm
          khataId={khata.id}
          defaultDate={todayStr}
          dailyRateDisplay={formatTakaAbs(khata.dailyRatePaisa)}
        />
      </section>

      {/* Add Payment */}
      <section className="khata-rule py-6">
        <h2 className="mb-3 text-lg font-bold text-ink">নতুন পরিশোধ যোগ করুন</h2>
        <AddPaymentForm khataId={khata.id} defaultDate={todayStr} />
      </section>

      {/* Work day history */}
      <section className="khata-rule py-6">
        <h2 className="text-lg font-bold text-ink">হাজিরার তালিকা</h2>
        {recentWorkDays.length === 0 ? (
          <p className="mt-3 text-ink-soft">
            এখনো কোনো হাজিরা লেখা হয়নি। উপরের ফর্ম থেকে প্রথম হাজিরা যোগ করুন।
          </p>
        ) : (
          <ul className="mt-3">
            {recentWorkDays.map((wd) => {
              const marks = getTwoMarks({
                status: wd.status,
                createdById: wd.createdById,
                employerId: khata.employerId,
                workerId: khata.workerId,
              });
              const isCreator = wd.createdById === user.id;
              const isPending = wd.status === "PENDING";

              return (
                <li key={wd.id} className="khata-rule space-y-2 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-ink">
                      {formatBanglaDate(wd.workDate)}
                      {wd.isCorrection ? " (সংশোধন)" : ""}
                    </p>
                    <p className="text-lg font-bold text-ink">
                      {formatSignedAmount(wd.amountPaisa)}
                    </p>
                  </div>
                  {wd.note && <p className="text-sm text-ink">{wd.note}</p>}
                  {wd.disputeReason && (
                    <p className="border-l-2 border-accent-red pl-2 text-xs font-medium text-accent-red">
                      আপত্তির কারণ: {wd.disputeReason}
                    </p>
                  )}
                  <p className="text-xs text-ink-soft">
                    অবস্থা: {STATUS_TEXT[wd.status]} · লিখেছেন: {wd.createdBy.name}
                    {wd.confirmMethod ? ` · মাধ্যম: ${METHOD_TEXT[wd.confirmMethod]}` : ""}
                  </p>
                  <TwoMarks employer={marks.employer} worker={marks.worker} />

                  {isPending && !isCreator && (
                    <div className="space-y-2 pt-2">
                      <RecordConfirmButton
                        khataId={khata.id}
                        recordType="WORK_DAY"
                        recordId={wd.id}
                      />
                      <DisputeForm
                        khataId={khata.id}
                        recordType="WORK_DAY"
                        recordId={wd.id}
                      />
                    </div>
                  )}

                  {isPending && isCreator && (
                    <div className="space-y-2 pt-2">
                      {isEmployer && workerActivated && !workerPinLocked && (
                        <>
                          <WorkerPinConfirmForm
                            khataId={khata.id}
                            recordType="WORK_DAY"
                            recordId={wd.id}
                          />
                          <WorkerPinDisputeForm
                            khataId={khata.id}
                            recordType="WORK_DAY"
                            recordId={wd.id}
                          />
                        </>
                      )}
                      {isEmployer && workerPinLocked && (
                        <p className="text-xs font-medium text-accent-red">
                          শ্রমিকের PIN লক আছে। শ্রমিক নিজে লগইন করে নিশ্চিত বা PIN বদলাবেন।
                        </p>
                      )}
                      <RecordCancelButton
                        khataId={khata.id}
                        recordType="WORK_DAY"
                        recordId={wd.id}
                      />
                    </div>
                  )}

                  {wd.status === "CONFIRMED" && !wd.isCorrection && (
                    <div className="pt-2">
                      <RequestCorrectionForm
                        khataId={khata.id}
                        targetType="WORK_DAY"
                        targetId={wd.id}
                        originalAmountTaka={paisaToPlainTaka(wd.amountPaisa)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Payment history */}
      <section className="khata-rule py-6">
        <h2 className="text-lg font-bold text-ink">পরিশোধের তালিকা</h2>
        {recentPayments.length === 0 ? (
          <p className="mt-3 text-ink-soft">এখনো কোনো পরিশোধ লেখা হয়নি।</p>
        ) : (
          <ul className="mt-3">
            {recentPayments.map((pay) => {
              const marks = getTwoMarks({
                status: pay.status,
                createdById: pay.createdById,
                employerId: khata.employerId,
                workerId: khata.workerId,
              });
              const isCreator = pay.createdById === user.id;
              const isPending = pay.status === "PENDING";

              return (
                <li key={pay.id} className="khata-rule space-y-2 py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-ink">
                      {formatBanglaDate(pay.paymentDate)}
                      {pay.isCorrection ? " (সংশোধন)" : ""}
                    </p>
                    <p className="text-lg font-bold text-ink">
                      {formatSignedAmount(pay.amountPaisa)}
                    </p>
                  </div>
                  {pay.note && <p className="text-sm text-ink">{pay.note}</p>}
                  {pay.disputeReason && (
                    <p className="border-l-2 border-accent-red pl-2 text-xs font-medium text-accent-red">
                      আপত্তির কারণ: {pay.disputeReason}
                    </p>
                  )}
                  <p className="text-xs text-ink-soft">
                    অবস্থা: {STATUS_TEXT[pay.status]} · লিখেছেন: {pay.createdBy.name}
                    {pay.confirmMethod ? ` · মাধ্যম: ${METHOD_TEXT[pay.confirmMethod]}` : ""}
                  </p>
                  <TwoMarks employer={marks.employer} worker={marks.worker} />

                  {isPending && !isCreator && (
                    <div className="space-y-2 pt-2">
                      <RecordConfirmButton
                        khataId={khata.id}
                        recordType="PAYMENT"
                        recordId={pay.id}
                      />
                      <DisputeForm
                        khataId={khata.id}
                        recordType="PAYMENT"
                        recordId={pay.id}
                      />
                    </div>
                  )}

                  {isPending && isCreator && (
                    <div className="space-y-2 pt-2">
                      {isEmployer && workerActivated && !workerPinLocked && (
                        <>
                          <WorkerPinConfirmForm
                            khataId={khata.id}
                            recordType="PAYMENT"
                            recordId={pay.id}
                          />
                          <WorkerPinDisputeForm
                            khataId={khata.id}
                            recordType="PAYMENT"
                            recordId={pay.id}
                          />
                        </>
                      )}
                      {isEmployer && workerPinLocked && (
                        <p className="text-xs font-medium text-accent-red">
                          শ্রমিকের PIN লক আছে। শ্রমিক নিজে লগইন করে নিশ্চিত বা PIN বদলাবেন।
                        </p>
                      )}
                      <RecordCancelButton
                        khataId={khata.id}
                        recordType="PAYMENT"
                        recordId={pay.id}
                      />
                    </div>
                  )}

                  {pay.status === "CONFIRMED" && !pay.isCorrection && (
                    <div className="pt-2">
                      <RequestCorrectionForm
                        khataId={khata.id}
                        targetType="PAYMENT"
                        targetId={pay.id}
                        originalAmountTaka={paisaToPlainTaka(pay.amountPaisa)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Employer-only settings for this khata */}
      {isEmployer && (
        <section className="space-y-6 py-6">
          <div>
            <h2 className="mb-3 text-lg font-bold text-ink">দৈনিক মজুরি পরিবর্তন</h2>
            <p className="mb-2 text-sm text-ink-soft">
              মজুরি পরিবর্তন করলে আগের কোনো হাজিরার টাকা বদলাবে না।
            </p>
            <UpdateDailyRateForm
              khataId={khata.id}
              currentRateTaka={paisaToPlainTaka(khata.dailyRatePaisa)}
            />
          </div>

          {!workerActivated && !khata.worker.isDemo && (
            <div className="border-t border-rule pt-6">
              <h2 className="mb-2 text-lg font-bold text-ink">অ্যাক্টিভেশন কোড</h2>
              <p className="mb-3 text-sm text-ink-soft">
                শ্রমিক এখনো অ্যাকাউন্ট চালু করেননি। কোড হারিয়ে গেলে নতুন কোড দিন।
              </p>
              <ReissueCodeForm khataId={khata.id} />
            </div>
          )}
        </section>
      )}
    </main>
  );
}
