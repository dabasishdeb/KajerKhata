import Link from "next/link";
import { RedeemRecoveryForm } from "@/components/phase4-forms";

export default function RecoverPage() {
  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <header className="khata-rule pb-4">
        <Link
          href="/login"
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          ← লগইন পাতায় ফিরে যান
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-ink">অ্যাকাউন্ট রিকভারি</h1>
        <p className="mt-1 text-sm text-ink-soft">
          অ্যাডমিনের দেওয়া একবারের কোড দিয়ে পাসওয়ার্ড বা লক হওয়া PIN রিসেট করুন।
        </p>
      </header>

      <section className="py-6">
        <RedeemRecoveryForm />
      </section>
    </main>
  );
}
