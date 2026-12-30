import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterEmployerForm } from "@/components/auth-forms";
import { homePathForRole } from "@/lib/auth";
import { getCurrentUser } from "@/lib/session-cookie";

async function RegisterRedirectCheck() {
  const user = await getCurrentUser();
  if (user) {
    redirect(homePathForRole(user.role));
  }
  return null;
}

export default function RegisterPage() {
  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <Suspense fallback={null}>
        <RegisterRedirectCheck />
      </Suspense>

      <header className="khata-rule pb-4">
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          মূল পাতায় ফিরে যান
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-ink">মালিক রেজিস্ট্রেশন</h1>
        <p className="mt-1 text-sm text-ink-soft">
          শ্রমিকরা নিজে সাইন-আপ করেন না; মালিকের দেওয়া কোড দিয়ে অ্যাকাউন্ট চালু করেন।
        </p>
      </header>

      <section className="khata-rule py-6">
        <RegisterEmployerForm />
      </section>

      <nav className="py-5">
        <Link
          href="/login"
          className="inline-flex min-h-[48px] items-center text-accent-red underline underline-offset-4"
        >
          আগেই অ্যাকাউন্ট আছে? লগইন করুন
        </Link>
      </nav>
    </main>
  );
}
