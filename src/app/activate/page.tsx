import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActivateWorkerForm } from "@/components/auth-forms";
import { homePathForRole } from "@/lib/auth";
import { getCurrentUser } from "@/lib/session-cookie";

async function ActivateRedirectCheck() {
  const user = await getCurrentUser();
  if (user) {
    redirect(homePathForRole(user.role));
  }
  return null;
}

export default function ActivatePage() {
  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <Suspense fallback={null}>
        <ActivateRedirectCheck />
      </Suspense>

      <header className="khata-rule pb-4">
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          মূল পাতায় ফিরে যান
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-ink">শ্রমিক অ্যাকাউন্ট চালু</h1>
        <p className="mt-1 text-sm text-ink-soft">
          মালিকের দেওয়া একবারের কোড দিয়ে আপনার পাসওয়ার্ড ও PIN সেট করুন।
        </p>
      </header>

      <section className="khata-rule py-6">
        <ActivateWorkerForm />
      </section>

      <nav className="py-5">
        <Link
          href="/login"
          className="inline-flex min-h-[48px] items-center text-accent-red underline underline-offset-4"
        >
          লগইন পাতায় ফিরে যান
        </Link>
      </nav>
    </main>
  );
}
