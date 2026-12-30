import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CreateShareLinkForm,
  RevokeShareLinkButton,
} from "@/components/proof-components";
import { SessionBar } from "@/components/session-bar";
import { prisma } from "@/lib/db";
import { formatBanglaDateTime } from "@/lib/format";
import { PROOF_LIMITATION_TEXT, verifyKhataChain } from "@/lib/proof";
import { requirePageUser } from "@/lib/session-cookie";

async function ShareManageContent({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser(["EMPLOYER", "WORKER"]);
  const { id } = await params;

  const khata = await prisma.khata.findUnique({
    where: { id },
    include: {
      employer: { select: { id: true, name: true } },
      worker: { select: { id: true, name: true } },
    },
  });

  if (!khata || khata.isDemo !== user.isDemo) {
    notFound();
  }

  const isOwner =
    (user.role === "EMPLOYER" && khata.employerId === user.id) ||
    (user.role === "WORKER" && khata.workerId === user.id);
  if (!isOwner) {
    notFound();
  }

  const now = new Date();
  const [links, chainCheck] = await Promise.all([
    prisma.shareLink.findMany({
      where: { khataId: khata.id },
      include: {
        createdBy: { select: { name: true } },
        revokedBy: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    verifyKhataChain(prisma, khata.id),
  ]);

  const backHref =
    user.role === "EMPLOYER"
      ? `/employer/khatas/${khata.id}`
      : `/worker/khatas/${khata.id}`;

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <SessionBar user={user} />

      <div className="khata-rule py-3">
        <Link
          href={backHref}
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          ← খাতায় ফিরে যান
        </Link>
        <h1 className="text-2xl font-bold text-ink">যাচাই ও শেয়ার লিংক</h1>
        <p className="text-sm text-ink-soft">
          {khata.employer.name} ↔ {khata.worker.name}
        </p>
      </div>

      {/* Chain check summary */}
      <section className="khata-rule py-5">
        <h2 className="text-lg font-bold text-ink">রেকর্ড চেইন যাচাই</h2>
        <p
          className={`mt-2 border-l-2 pl-3 text-sm font-medium ${
            chainCheck.valid
              ? "border-ink text-ink"
              : "border-accent-red text-accent-red"
          }`}
        >
          {chainCheck.valid
            ? "এই খাতার সব রেকর্ড ও অডিট চেইন ঠিক আছে—কোনো অমিল পাওয়া যায়নি।"
            : `সতর্কতা: ${chainCheck.reason ?? "রেকর্ড ও অডিট চেইনের মধ্যে অমিল পাওয়া গেছে।"}`}
        </p>
        {chainCheck.latestCode && (
          <p className="mt-2 break-all font-mono text-xs text-ink-soft">
            সর্বশেষ চেইন কোড: {chainCheck.latestCode}
          </p>
        )}
        <p className="mt-3 text-xs text-ink-soft">{PROOF_LIMITATION_TEXT}</p>
      </section>

      {/* Create share link */}
      <section className="khata-rule py-5">
        <h2 className="mb-2 text-lg font-bold text-ink">নতুন শেয়ার লিংক ও QR</h2>
        <p className="mb-4 text-sm text-ink-soft">
          লগইন ছাড়াই যে কেউ শুধু পড়ার জন্য এই খাতার বিবরণী দেখতে পারবেন। কোনো
          মোবাইল নম্বর দেখানো হবে না। মেয়াদ ৯০ দিন এবং যেকোনো সময় বাতিল করা যাবে।
        </p>
        <CreateShareLinkForm khataId={khata.id} />
      </section>

      {/* Existing links */}
      <section className="py-5">
        <h2 className="text-lg font-bold text-ink">আগের শেয়ার লিংকগুলো</h2>
        {links.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">
            এখনো কোনো শেয়ার লিংক তৈরি করা হয়নি।
          </p>
        ) : (
          <ul className="mt-3">
            {links.map((link) => {
              const isRevoked = link.revokedAt !== null;
              const isExpired = link.expiresAt.getTime() <= now.getTime();
              const statusLabel = isRevoked
                ? "বাতিল"
                : isExpired
                  ? "মেয়াদ শেষ"
                  : "সক্রিয়";

              return (
                <li key={link.id} className="khata-rule space-y-2 py-4 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-ink">অবস্থা: {statusLabel}</p>
                    <p className="text-xs text-ink-soft">
                      তৈরি: {formatBanglaDateTime(link.createdAt)}
                    </p>
                  </div>
                  <p className="text-xs text-ink-soft">
                    তৈরি করেছেন: {link.createdBy.name} · মেয়াদ শেষ:{" "}
                    {formatBanglaDateTime(link.expiresAt)}
                  </p>
                  {isRevoked && link.revokedBy && (
                    <p className="text-xs text-accent-red">
                      বাতিল করেছেন: {link.revokedBy.name}
                    </p>
                  )}
                  {!isRevoked && !isExpired && (
                    <div className="pt-1">
                      <RevokeShareLinkButton khataId={khata.id} linkId={link.id} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

export default function KhataSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">লোড হচ্ছে...</p>}>
      <ShareManageContent params={params} />
    </Suspense>
  );
}
