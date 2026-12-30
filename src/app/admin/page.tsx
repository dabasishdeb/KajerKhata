import { Suspense } from "react";
import { SessionBar } from "@/components/session-bar";
import { prisma } from "@/lib/db";
import { toBanglaDigits } from "@/lib/digits";
import { requirePageUser } from "@/lib/session-cookie";

async function AdminContent() {
  const user = await requirePageUser(["ADMIN"]);

  const [employerCount, workerCount, khataCount] = await Promise.all([
    prisma.user.count({ where: { role: "EMPLOYER", isDemo: user.isDemo } }),
    prisma.user.count({ where: { role: "WORKER", isDemo: user.isDemo } }),
    prisma.khata.count({ where: { isDemo: user.isDemo } }),
  ]);

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <SessionBar user={user} />

      <section className="py-6">
        <h1 className="text-2xl font-bold text-ink">অ্যাডমিন পাতা</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {user.isDemo
            ? "ডেমো অ্যাডমিন শুধু ডেমো অ্যাকাউন্ট ও ডেমো খাতা দেখতে পাবেন।"
            : "আসল অ্যাডমিন শুধু আসল অ্যাকাউন্ট ও খাতা দেখতে পাবেন।"}
        </p>

        <ul className="mt-5">
          <li className="khata-rule flex justify-between py-3">
            <span className="text-ink-soft">মালিক</span>
            <span className="font-semibold text-ink">{toBanglaDigits(employerCount)}</span>
          </li>
          <li className="khata-rule flex justify-between py-3">
            <span className="text-ink-soft">শ্রমিক</span>
            <span className="font-semibold text-ink">{toBanglaDigits(workerCount)}</span>
          </li>
          <li className="khata-rule flex justify-between py-3">
            <span className="text-ink-soft">মোট খাতা</span>
            <span className="font-semibold text-ink">{toBanglaDigits(khataCount)}</span>
          </li>
        </ul>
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
