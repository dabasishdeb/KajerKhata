import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import type { SessionUser } from "@/lib/auth";

const ROLE_LABEL: Record<SessionUser["role"], string> = {
  EMPLOYER: "মালিক",
  WORKER: "শ্রমিক",
  ADMIN: "অ্যাডমিন",
};

export function SessionBar({ user }: { user: SessionUser }) {
  return (
    <header className="khata-rule flex flex-wrap items-center justify-between gap-3 pb-4">
      <div>
        <p className="text-sm font-medium text-accent-red">
          {ROLE_LABEL[user.role]}
          {user.isDemo ? " · ডেমো" : ""}
        </p>
        <p className="text-lg font-bold text-ink">{user.name}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/settings"
          className="inline-flex min-h-[48px] items-center border border-ink-soft px-4 text-sm font-medium text-ink hover:border-ink"
        >
          সেটিংস
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            className="min-h-[48px] border border-accent-red px-4 text-sm font-semibold text-accent-red"
          >
            লগআউট
          </button>
        </form>
      </div>
    </header>
  );
}
