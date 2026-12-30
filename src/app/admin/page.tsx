import { Suspense } from "react";
import Link from "next/link";
import {
  IssueRecoveryForm,
  ResolveCorrectionForm,
  ResolveDisputeForm,
} from "@/components/phase4-forms";
import { SessionBar } from "@/components/session-bar";
import { prisma } from "@/lib/db";
import { toBanglaDigits } from "@/lib/digits";
import { formatBanglaDate, formatTakaAbs } from "@/lib/format";
import { requirePageUser } from "@/lib/session-cookie";

async function AdminContent() {
  const user = await requirePageUser(["ADMIN"]);

  const [
    employerCount,
    workerCount,
    khataCount,
    disputedWorkDays,
    disputedPayments,
    pendingCorrections,
    managedUsers,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "EMPLOYER", isDemo: user.isDemo } }),
    prisma.user.count({ where: { role: "WORKER", isDemo: user.isDemo } }),
    prisma.khata.count({ where: { isDemo: user.isDemo } }),
    prisma.workDay.findMany({
      where: { status: "DISPUTED", khata: { isDemo: user.isDemo } },
      include: {
        khata: {
          include: {
            employer: { select: { name: true } },
            worker: { select: { name: true } },
          },
        },
        createdBy: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 30,
    }),
    prisma.payment.findMany({
      where: { status: "DISPUTED", khata: { isDemo: user.isDemo } },
      include: {
        khata: {
          include: {
            employer: { select: { name: true } },
            worker: { select: { name: true } },
          },
        },
        createdBy: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 30,
    }),
    prisma.correctionRequest.findMany({
      where: { status: "PENDING", khata: { isDemo: user.isDemo } },
      include: {
        khata: {
          include: {
            employer: { select: { name: true } },
            worker: { select: { name: true } },
          },
        },
        requestedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.user.findMany({
      where: { isDemo: user.isDemo, role: { in: ["EMPLOYER", "WORKER"] } },
      select: { id: true, name: true, phone: true, role: true },
      orderBy: { name: "asc" },
      take: 100,
    }),
  ]);

  const totalDisputes = disputedWorkDays.length + disputedPayments.length;

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <SessionBar user={user} />

      <section className="khata-rule py-6">
        <h1 className="text-2xl font-bold text-ink">অ্যাডমিন পাতা</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {user.isDemo
            ? "ডেমো অ্যাডমিন শুধু ডেমো অ্যাকাউন্ট ও ডেমো খাতা দেখতে পাবেন।"
            : "আসল অ্যাডমিন শুধু আসল অ্যাকাউন্ট ও খাতা দেখতে পাবেন।"}
        </p>

        <ul className="mt-4">
          <li className="khata-rule flex justify-between py-2.5">
            <span className="text-ink-soft">মালিক / শ্রমিক / খাতা</span>
            <span className="font-semibold text-ink">
              {toBanglaDigits(employerCount)} / {toBanglaDigits(workerCount)} /{" "}
              {toBanglaDigits(khataCount)}
            </span>
          </li>
          <li className="khata-rule flex justify-between py-2.5">
            <span className="text-ink-soft">আপত্তি অপেক্ষমাণ</span>
            <span className="font-semibold text-ink">{toBanglaDigits(totalDisputes)}</span>
          </li>
          <li className="khata-rule flex justify-between py-2.5">
            <span className="text-ink-soft">সংশোধন অনুরোধ</span>
            <span className="font-semibold text-ink">
              {toBanglaDigits(pendingCorrections.length)}
            </span>
          </li>
        </ul>

        <div className="mt-4">
          <Link
            href="/admin/audit"
            className="inline-flex min-h-[48px] items-center border border-ink-soft px-4 text-sm font-medium text-ink hover:border-ink"
          >
            অডিট লগ দেখুন
          </Link>
        </div>
      </section>

      {/* Disputes queue */}
      <section className="khata-rule py-6">
        <h2 className="text-xl font-bold text-ink">আপত্তি নিষ্পত্তি</h2>
        {totalDisputes === 0 ? (
          <p className="mt-3 text-ink-soft">এখন কোনো অপেক্ষমাণ আপত্তি নেই।</p>
        ) : (
          <ul className="mt-3 space-y-4">
            {disputedWorkDays.map((wd) => (
              <li key={wd.id} className="border border-accent-red p-4">
                <p className="font-semibold text-ink">
                  হাজিরা · {formatTakaAbs(wd.amountPaisa)} · {formatBanglaDate(wd.workDate)}
                </p>
                <p className="text-sm text-ink-soft">
                  {wd.khata.employer.name} ↔ {wd.khata.worker.name} (লিখেছেন: {wd.createdBy.name})
                </p>
                {wd.disputeReason && (
                  <p className="mt-1 text-sm font-medium text-accent-red">
                    আপত্তির কারণ: {wd.disputeReason}
                  </p>
                )}
                <ResolveDisputeForm
                  khataId={wd.khataId}
                  recordType="WORK_DAY"
                  recordId={wd.id}
                />
              </li>
            ))}

            {disputedPayments.map((pay) => (
              <li key={pay.id} className="border border-accent-red p-4">
                <p className="font-semibold text-ink">
                  পরিশোধ · {formatTakaAbs(pay.amountPaisa)} · {formatBanglaDate(pay.paymentDate)}
                </p>
                <p className="text-sm text-ink-soft">
                  {pay.khata.employer.name} ↔ {pay.khata.worker.name} (লিখেছেন: {pay.createdBy.name})
                </p>
                {pay.disputeReason && (
                  <p className="mt-1 text-sm font-medium text-accent-red">
                    আপত্তির কারণ: {pay.disputeReason}
                  </p>
                )}
                <ResolveDisputeForm
                  khataId={pay.khataId}
                  recordType="PAYMENT"
                  recordId={pay.id}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Correction requests queue */}
      <section className="khata-rule py-6">
        <h2 className="text-xl font-bold text-ink">সংশোধন অনুরোধ</h2>
        {pendingCorrections.length === 0 ? (
          <p className="mt-3 text-ink-soft">এখন কোনো সংশোধন অনুরোধ নেই।</p>
        ) : (
          <ul className="mt-3 space-y-4">
            {pendingCorrections.map((req) => (
              <li key={req.id} className="border border-ink-soft p-4">
                <p className="font-semibold text-ink">
                  {req.targetType === "WORK_DAY" ? "হাজিরা" : "পরিশোধ"} · প্রস্তাবিত:{" "}
                  {formatTakaAbs(req.proposedAmountPaisa)}
                </p>
                <p className="text-sm text-ink-soft">
                  {req.khata.employer.name} ↔ {req.khata.worker.name} (অনুরোধকারী:{" "}
                  {req.requestedBy.name})
                </p>
                <p className="mt-1 text-sm text-ink">কারণ: {req.reason}</p>
                <ResolveCorrectionForm requestId={req.id} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Recovery code issuer */}
      <section className="py-6">
        <h2 className="mb-2 text-xl font-bold text-ink">অ্যাকাউন্ট রিকভারি কোড ইস্যু</h2>
        {user.isDemo ? (
          <p className="mb-3 border-l-2 border-accent-red pl-3 text-sm font-medium text-accent-red">
            ডেমো অ্যাডমিন ডেমো অ্যাকাউন্টের পাসওয়ার্ড বা PIN রিকভারি কোড ইস্যু করতে পারবেন না।
          </p>
        ) : (
          <p className="mb-4 text-sm text-ink-soft">
            SMS ছাড়া পাসওয়ার্ড ভুলে গেলে বা PIN লক হলে ব্যবহারকারীকে একবারের কোড দিন।
          </p>
        )}
        <IssueRecoveryForm users={managedUsers} disabled={user.isDemo} />
      </section>
    </main>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">লোড হচ্ছে...</p>}>
      <AdminContent />
    </Suspense>
  );
}
