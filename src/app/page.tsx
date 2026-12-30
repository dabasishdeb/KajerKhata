import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/db";

async function DatabaseStatus() {
  let dbReady = false;
  if (process.env.DATABASE_URL) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbReady = true;
    } catch {
      dbReady = false;
    }
  }

  return (
    <p className="mt-2 text-ink-soft">
      {dbReady
        ? "ডেটাবেস সংযোগ সক্রিয় আছে।"
        : "ডেটাবেস সংযোগ পাওয়া যায়নি। .env ফাইলে DATABASE_URL যাচাই করুন।"}
    </p>
  );
}

export default function HomePage() {
  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <header className="khata-rule pb-4">
        <p className="text-sm font-medium text-accent-red">হালখাতা · SDG 8.8</p>
        <h1 className="mt-1 text-3xl font-bold text-ink">কাজের খাতা</h1>
      </header>

      <section className="khata-rule py-6">
        <p className="text-ink">
          দিনমজুর ও অনিয়মিত কর্মীদের কাজের দিন (হাজিরা) এবং পাওনা মজুরির হিসাব
          রাখার সহজ বাংলা খাতা। মালিক ও শ্রমিক—উভয় পক্ষই প্রতিটি রেকর্ড নিশ্চিত
          করতে পারবেন।
        </p>
      </section>

      <section className="khata-rule py-5">
        <h2 className="text-lg font-semibold text-ink">বর্তমান অবস্থা</h2>
        <Suspense fallback={<p className="mt-2 text-ink-soft">যাচাই করা হচ্ছে...</p>}>
          <DatabaseStatus />
        </Suspense>
      </section>

      <nav className="py-6">
        <Link
          href="/docs"
          className="inline-flex min-h-[48px] items-center border border-ink-soft px-5 font-medium text-ink hover:border-ink"
        >
          ডকুমেন্টেশন দেখুন
        </Link>
      </nav>
    </main>
  );
}
