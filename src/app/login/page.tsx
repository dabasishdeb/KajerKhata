import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth-forms";
import { homePathForRole } from "@/lib/auth";
import { getCurrentUser } from "@/lib/session-cookie";

async function LoginRedirectCheck() {
  const user = await getCurrentUser();
  if (user) {
    redirect(homePathForRole(user.role));
  }
  return null;
}

export default function LoginPage() {
  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <Suspense fallback={null}>
        <LoginRedirectCheck />
      </Suspense>

      <header className="khata-rule pb-4">
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          মূল পাতায় ফিরে যান
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-ink">লগইন</h1>
      </header>

      <section className="khata-rule py-6">
        <LoginForm />
      </section>

      <nav className="flex flex-col gap-3 py-5 text-ink">
        <Link
          href="/register"
          className="inline-flex min-h-[48px] items-center border border-ink-soft px-4 font-medium hover:border-ink"
        >
          নতুন মালিক অ্যাকাউন্ট খুলুন
        </Link>
        <Link
          href="/activate"
          className="inline-flex min-h-[48px] items-center border border-ink-soft px-4 font-medium hover:border-ink"
        >
          শ্রমিক অ্যাক্টিভেশন কোড দিয়ে চালু করুন
        </Link>
        <Link
          href="/recover"
          className="inline-flex min-h-[48px] items-center text-sm text-accent-red underline underline-offset-4"
        >
          পাসওয়ার্ড বা PIN ভুলে গেছেন? রিকভারি কোড ব্যবহার করুন
        </Link>
      </nav>
    </main>
  );
}
