import Link from "next/link";

export default function DocsPage() {
  return (
    <main className="khata-margin pl-4 sm:pl-6">
      <header className="khata-rule pb-4">
        <Link
          href="/"
          className="inline-flex min-h-[48px] items-center text-sm font-medium text-accent-red underline underline-offset-4"
        >
          মূল পাতায় ফিরে যান
        </Link>
        <h1 className="mt-1 text-2xl font-bold text-ink">ডকুমেন্টেশন</h1>
      </header>

      <section className="khata-rule py-5">
        <h2 className="text-lg font-semibold text-ink">পরিচিতি</h2>
        <p className="mt-2 text-ink">
          কাজের খাতা (KajerKhata) হলো একটি বাংলা-প্রথম, মোবাইল-উপযোগী ওয়েব
          অ্যাপ—যেখানে মালিক ও শ্রমিক উভয় পক্ষের নিশ্চিত করা হাজিরা ও মজুরির
          হিসাব রাখা হবে। এটি SEU CS Spark&apos;26 (Round 1)-এর জন্য তৈরি, লক্ষ্য
          SDG 8 (Target 8.8: শ্রম অধিকার ও নিরাপদ কর্মপরিবেশ)।
        </p>
      </section>

      <section className="khata-rule py-5">
        <h2 className="text-lg font-semibold text-ink">এখন পর্যন্ত যা তৈরি হয়েছে (Phase 1–3)</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
          <li>Next.js (App Router, TypeScript strict, Tailwind CSS) প্রকল্প কাঠামো</li>
          <li>PostgreSQL (Neon) ও Prisma সম্পূর্ণ ডেটাবেস স্কিমা ও মাইগ্রেশন (একই দিনে একটি সক্রিয় হাজিরা সীমাবদ্ধতাসহ)</li>
          <li>ডিজাইন টোকেন ও Hind Siliguri বাংলা ফন্ট</li>
          <li>মালিক রেজিস্ট্রেশন, লগইন, লগআউট ও PostgreSQL-ভিত্তিক সেশন</li>
          <li>শ্রমিক অ্যাক্টিভেশন কোড, কোড পুনরায় দেওয়া ও দ্বিতীয় মালিকের সাথে সম্মতিভিত্তিক লিংক</li>
          <li>পাসওয়ার্ড ও PIN সেট/পরিবর্তন (ডেমো অ্যাকাউন্টে নিষিদ্ধ)</li>
          <li>রোল-ভিত্তিক রাউট সুরক্ষা (`/employer`, `/worker`, `/admin`, `/settings`)</li>
          <li>হাজিরা ও পরিশোধ যোগ, উভয় পক্ষের নিশ্চিতকরণ (নিজ ডিভাইস ও মালিকের ডিভাইসে PIN দিয়ে ৫ বারে লকসহ) ও নিজ পেন্ডিং রেকর্ড বাতিল</li>
          <li>পাওনা ও অপেক্ষমাণ হিসাব আলাদা প্রদর্শন (ঋণাত্মক ব্যালেন্স `অগ্রিম` হিসেবে)</li>
          <li>মালিক ও শ্রমিকের দুটি সিল মার্ক, শ্রমিকের হোম পাতা ও মাসের হাজিরা গ্রিড</li>
          <li>প্রতিটি খাতার জন্য SHA-256 হ্যাশ চেইনসহ অডিট লগ</li>
          <li>PostgreSQL-ভিত্তিক রেট লিমিটিং ও CLI অ্যাডমিন তৈরির কমান্ড (`npm run admin:create`)</li>
          <li>ডেমো অ্যাকাউন্ট seed ও reset স্ক্রিপ্ট (`npm run demo:seed`, `npm run demo:reset`)</li>
        </ul>
      </section>

      <section className="khata-rule py-5">
        <h2 className="text-lg font-semibold text-ink">ডেমো লগইন তথ্য (সিন্থেটিক ডেটা)</h2>
        <p className="mt-1 text-sm text-ink-soft">
          নিচের সব ডেমো অ্যাকাউন্টের পাসওয়ার্ড: <code>DemoUser#2026</code> (শ্রমিকদের PIN: <code>2468</code>)।
          ডেমো অ্যাকাউন্টের পাসওয়ার্ড বা PIN পরিবর্তন করা যায় না এবং ডেমো অ্যাডমিন শুধু ডেমো ডেটা দেখেন।
        </p>
        <ul className="mt-3 space-y-1 text-sm text-ink">
          <li>অ্যাডমিন: <code>01700000001</code></li>
          <li>মালিক ১ (রহিম কনস্ট্রাকশন): <code>01700000002</code></li>
          <li>মালিক ২ (করিম এন্টারপ্রাইজ): <code>01700000003</code></li>
          <li>শ্রমিক ১ (সোহেল মিয়া): <code>01700000011</code></li>
          <li>শ্রমিক ২ (জামাল হোসেন): <code>01700000012</code></li>
          <li>শ্রমিক ৩ (নাসিমা বেগম): <code>01700000013</code></li>
          <li>শ্রমিক ৪ (রফিকুল ইসলাম): <code>01700000014</code></li>
        </ul>
      </section>

      <section className="khata-rule py-5">
        <h2 className="text-lg font-semibold text-ink">জানা সীমাবদ্ধতা</h2>
        <p className="mt-2 text-ink">
          SMS যাচাইকরণ ছাড়া একটি মোবাইল নম্বর আসলে কার দখলে আছে তা এই অ্যাপ
          প্রমাণ করতে পারে না। রেজিস্ট্রেশন, অ্যাকাউন্ট চালু করা, রিকভারি এবং PIN
          নিশ্চিতকরণ—সবই সৎভাবে কোড ও তথ্য হস্তান্তরের ওপর নির্ভর করে।
        </p>
      </section>
    </main>
  );
}
