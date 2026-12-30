import { Suspense } from "react";
import { SessionBar } from "@/components/session-bar";
import { prisma } from "@/lib/db";
import { toBanglaDigits } from "@/lib/digits";
import { requirePageUser } from "@/lib/session-cookie";

async function WorkerContent() {
  const user = await requirePageUser(["WORKER"]);
  const khatas = await prisma.khata.findMany({
    where: {
      workerId: user.id,
      isDemo: user.isDemo,
    },
    include: {
      employer: {
        select: { name: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <SessionBar user={user} />

      <section className="py-6">
        <h1 className="text-2xl font-bold text-ink">শ্রমিকের খাতা</h1>
        <p className="mt-1 text-sm text-ink-soft">
          এখানে শুধু আপনার নিজের কাজের খাতা দেখা যাবে।
        </p>

        {khatas.length === 0 ? (
          <p className="khata-rule mt-6 py-4 text-ink-soft">
            এখনো কোনো মালিকের সাথে আপনার খাতা যুক্ত হয়নি।
          </p>
        ) : (
          <ul className="mt-4">
            {khatas.map((khata) => (
              <li key={khata.id} className="khata-rule py-4">
                <p className="font-semibold text-ink">{khata.employer.name}</p>
                <p className="text-sm text-ink-soft">
                  দৈনিক মজুরি: ৳{toBanglaDigits(Math.round(khata.dailyRatePaisa / 100))}
                </p>
                <p className="text-sm text-ink-soft">
                  অবস্থা: {khata.status === "ACTIVE" ? "সক্রিয়" : "সম্মতির অপেক্ষায়"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

export default function WorkerPage() {
  return (
    <Suspense fallback={<p className="p-4 text-ink-soft">লোড হচ্ছে...</p>}>
      <WorkerContent />
    </Suspense>
  );
}
