import { Suspense } from "react";
import Link from "next/link";
import { ChangePasswordForm, ChangePinForm } from "@/components/auth-forms";
import { SessionBar } from "@/components/session-bar";
import { homePathForRole } from "@/lib/auth";
import { requirePageUser } from "@/lib/session-cookie";

async function SettingsContent() {
  const user = await requirePageUser();
  const home = homePathForRole(user.role);

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <SessionBar user={user} />

      <div className="khata-rule py-3">
        <Link
          href={home}
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          নিজের পাতায় ফিরে যান
        </Link>
        <h1 className="text-2xl font-bold text-ink">সেটিংস</h1>
        {user.isDemo && (
          <p className="mt-2 border-l-2 border-accent-red pl-3 text-sm font-medium text-accent-red">
            এটি ডেমো অ্যাকাউন্ট। ডেমো অ্যাকাউন্টের পাসওয়ার্ড বা PIN পরিবর্তন করা যাবে না।
          </p>
        )}
      </div>

      <section className="khata-rule py-6">
        <h2 className="mb-4 text-lg font-semibold text-ink">পাসওয়ার্ড পরিবর্তন</h2>
        <ChangePasswordForm disabled={user.isDemo} />
      </section>

      <section className="py-6">
        <h2 className="mb-2 text-lg font-semibold text-ink">PIN সেট বা পরিবর্তন</h2>
        {user.isPinLocked && (
          <p className="mb-3 text-sm font-medium text-accent-red">
            আপনার PIN সাময়িকভাবে লক আছে। নতুন PIN সেট করলে লক খুলে যাবে।
          </p>
        )}
        <ChangePinForm disabled={user.isDemo} />
      </section>
    </main>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">লোড হচ্ছে...</p>}>
      <SettingsContent />
    </Suspense>
  );
}
