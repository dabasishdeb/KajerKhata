import { Suspense } from "react";
import Link from "next/link";
import { SessionBar } from "@/components/session-bar";
import { prisma } from "@/lib/db";
import { toBanglaDigits, toEnglishDigits } from "@/lib/digits";
import { formatBanglaDateTime } from "@/lib/format";
import { requirePageUser } from "@/lib/session-cookie";

const PAGE_SIZE = 30;
const ROLE_BN: Record<string, string> = {
  EMPLOYER: "মালিক",
  WORKER: "শ্রমিক",
  ADMIN: "অ্যাডমিন",
};

async function AuditContent({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requirePageUser(["ADMIN"]);
  const sp = await searchParams;
  const rawPage = Number(toEnglishDigits(sp.page ?? "1"));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const where = {
    actor: { isDemo: user.isDemo },
  };

  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: {
        actor: { select: { name: true, role: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <SessionBar user={user} />

      <div className="khata-rule py-3">
        <Link
          href="/admin"
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          ← অ্যাডমিন পাতায় ফিরে যান
        </Link>
        <h1 className="text-2xl font-bold text-ink">অডিট লগ</h1>
        <p className="text-sm text-ink-soft">
          মোট রেকর্ড: {toBanglaDigits(total)} · পাতা {toBanglaDigits(page)} /{" "}
          {toBanglaDigits(totalPages)}
        </p>
      </div>

      {logs.length === 0 ? (
        <p className="py-6 text-ink-soft">এখনো কোনো অডিট লগ নেই।</p>
      ) : (
        <ul className="mt-2">
          {logs.map((log) => (
            <li key={log.id} className="khata-rule space-y-1 py-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-ink">{log.action}</p>
                <p className="text-xs text-ink-soft">{formatBanglaDateTime(log.createdAt)}</p>
              </div>
              <p className="text-ink-soft">
                করেছেন: {log.actor.name} ({ROLE_BN[log.actor.role] ?? log.actor.role}) · ধরন:{" "}
                {log.entityType}
              </p>
              <p className="break-all font-mono text-[11px] text-ink-soft">
                hash: {log.entryHash.slice(0, 16)}…
              </p>
            </li>
          ))}
        </ul>
      )}

      <nav className="flex items-center justify-between gap-2 py-6">
        {page > 1 ? (
          <Link
            href={`/admin/audit?page=${page - 1}`}
            className="inline-flex min-h-[48px] items-center border border-ink-soft px-4 text-sm text-ink"
          >
            ← আগের পাতা
          </Link>
        ) : (
          <span />
        )}
        {page < totalPages ? (
          <Link
            href={`/admin/audit?page=${page + 1}`}
            className="inline-flex min-h-[48px] items-center border border-ink-soft px-4 text-sm text-ink"
          >
            পরের পাতা →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </main>
  );
}

export default function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">অডিট লগ লোড হচ্ছে...</p>}>
      <AuditContent searchParams={searchParams} />
    </Suspense>
  );
}
