import { Suspense } from "react";
import Link from "next/link";
import { AddWorkerForm } from "@/components/khata-forms";
import { SessionBar } from "@/components/session-bar";
import { prisma } from "@/lib/db";
import { formatBalanceLabel, formatTakaAbs } from "@/lib/format";
import { computeKhataTotals } from "@/lib/ledger-math";
import { requirePageUser } from "@/lib/session-cookie";

async function EmployerContent() {
  const user = await requirePageUser(["EMPLOYER"]);
  const khatas = await prisma.khata.findMany({
    where: {
      employerId: user.id,
      isDemo: user.isDemo,
    },
    include: {
      worker: {
        select: { name: true },
      },
      workDays: {
        where: { status: { in: ["CONFIRMED", "PENDING"] } },
        select: { amountPaisa: true, status: true, isCorrection: true },
      },
      payments: {
        where: { status: { in: ["CONFIRMED", "PENDING"] } },
        select: { amountPaisa: true, status: true, isCorrection: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <SessionBar user={user} />

      <section className="khata-rule py-6">
        <h1 className="text-2xl font-bold text-ink">মালিকের খাতা</h1>
        <p className="mt-1 text-sm text-ink-soft">
          শুধু আপনার নিজের শ্রমিকদের খাতা ও হিসাব।
        </p>

        {khatas.length === 0 ? (
          <p className="mt-4 text-ink-soft">
            এখনো কোনো শ্রমিক যোগ করা হয়নি। নিচের ফর্ম থেকে প্রথম শ্রমিক যোগ করুন।
          </p>
        ) : (
          <ul className="mt-4">
            {khatas.map((khata) => {
              const totals = computeKhataTotals(khata.workDays, khata.payments);
              const bal = formatBalanceLabel(totals.balancePaisa);
              const pendingTotal = totals.pendingWagesPaisa + totals.pendingPaymentsPaisa;

              return (
                <li key={khata.id} className="khata-rule py-4">
                  <Link
                    href={`/employer/khatas/${khata.id}`}
                    className="block min-h-[48px] hover:opacity-85"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-lg font-semibold text-ink">
                        {khata.status === "ACTIVE"
                          ? khata.worker.name
                          : "শ্রমিকের সম্মতির অপেক্ষায়"}
                      </p>
                      <p className="font-bold text-ink">
                        {bal.label}: {bal.amountText}
                      </p>
                    </div>
                    <p className="text-sm text-ink-soft">
                      দৈনিক মজুরি: {formatTakaAbs(khata.dailyRatePaisa)}
                      {pendingTotal > 0 ? ` · অপেক্ষমাণ: ${formatTakaAbs(pendingTotal)}` : ""}
                    </p>
                    <p className="mt-1 text-sm font-medium text-accent-red underline underline-offset-4">
                      খাতা খুলুন
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="py-6">
        <h2 className="mb-3 text-xl font-bold text-ink">নতুন শ্রমিক যোগ করুন</h2>
        <p className="mb-4 text-sm text-ink-soft">
          শ্রমিকের মোবাইল নম্বরে আগে অ্যাকাউন্ট না থাকলে একবারের অ্যাক্টিভেশন কোড তৈরি হবে।
          আগে অ্যাকাউন্ট থাকলে শ্রমিক গ্রহণ করার পর তাঁর নাম দেখা যাবে।
        </p>
        <AddWorkerForm />
      </section>
    </main>
  );
}

export default function EmployerPage() {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">লোড হচ্ছে...</p>}>
      <EmployerContent />
    </Suspense>
  );
}
