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
        <h2 className="text-lg font-semibold text-ink">পরিচিতি ও সমস্যা</h2>
        <p className="mt-2 text-ink">
          কাজের খাতা (KajerKhata) হলো একটি বাংলা-প্রথম, মোবাইল-উপযোগী ওয়েব অ্যাপ।
          বাংলাদেশের দিনমজুর ও অনিয়মিত কর্মীদের প্রায়ই কাজের দিন বা পাওনা মজুরির
          কোনো লিখিত প্রমাণ থাকে না। এই অ্যাপটি মালিক ও শ্রমিক—উভয় পক্ষের নিশ্চিত
          করা হাজিরা ও মজুরির হিসাব রাখে। এটি SEU CS Spark&apos;26 (Round 1)-এর
          জন্য তৈরি, লক্ষ্য <strong>SDG 8, Target 8.8</strong> (শ্রম অধিকার ও নিরাপদ
          কর্মপরিবেশ)।
        </p>
      </section>

      <section className="khata-rule py-5">
        <h2 className="text-lg font-semibold text-ink">যা তৈরি হয়েছে</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
          <li>মালিক রেজিস্ট্রেশন, লগইন, লগআউট ও PostgreSQL-ভিত্তিক সেশন (`httpOnly`, `secure`, `sameSite`)</li>
          <li>শ্রমিক অ্যাক্টিভেশন কোড, কোড পুনরায় দেওয়া ও দ্বিতীয় মালিকের সাথে সম্মতিভিত্তিক লিংক</li>
          <li>পাসওয়ার্ড ও PIN সেট/পরিবর্তন (ডেমো অ্যাকাউন্টে নিষিদ্ধ)</li>
          <li>রোল-ভিত্তিক রাউট সুরক্ষা (`/employer`, `/worker`, `/admin`, `/admin/audit`, `/settings`)</li>
          <li>হাজিরা ও পরিশোধ যোগ, উভয় পক্ষের নিশ্চিতকরণ (নিজ ডিভাইস ও মালিকের ডিভাইসে PIN দিয়ে, ৫ বার ভুলে লক) ও নিজ পেন্ডিং রেকর্ড বাতিল</li>
          <li>পাওনা ও অপেক্ষমাণ হিসাব আলাদা প্রদর্শন (ঋণাত্মক ব্যালেন্স `অগ্রিম` হিসেবে)</li>
          <li>মালিক ও শ্রমিকের দুটি সিল মার্ক, শ্রমিকের হোম পাতা ও ৭-কলাম মাসের হাজিরা গ্রিড</li>
          <li>কারণসহ আপত্তি (PIN দিয়েও), অ্যাডমিন নিষ্পত্তি, সংশোধন অনুরোধ ও মূল রেকর্ড রেখে নতুন সংশোধন রেকর্ড</li>
          <li>অ্যাডমিনের একবারের রিকভারি কোড ও `/recover` পাতা</li>
          <li>প্রিন্টযোগ্য বাংলা হিসাব বিবরণী (`/khatas/[id]/statement`) ও `@media print` স্টাইল</li>
          <li>প্রতি-খাতা SHA-256 হ্যাশ চেইন, চেইন যাচাই, বিবরণীতে সর্বশেষ চেইন কোড</li>
          <li>লগইন ছাড়া শুধু পড়ার জন্য শেয়ার লিংক ও QR কোড (`/khatas/[id]/share` ও `/s/[token]`, ৯০ দিন মেয়াদ, বাতিলযোগ্য, ফোন নম্বর ছাড়া, রেট লিমিটেড)</li>
          <li>PostgreSQL-ভিত্তিক রেট লিমিটিং, সিকিউরিটি হেডার ও CLI অ্যাডমিন তৈরির কমান্ড</li>
        </ul>
      </section>

      <section className="khata-rule py-5">
        <h2 className="text-lg font-semibold text-ink">ডেমো লগইন তথ্য (সিন্থেটিক ডেটা)</h2>
        <p className="mt-1 text-sm text-ink-soft">
          নিচের সব ডেমো অ্যাকাউন্টের পাসওয়ার্ড: <code>DemoUser#2026</code> (শ্রমিকদের PIN:{" "}
          <code>2468</code>)। এই অ্যাকাউন্টগুলো সিন্থেটিক ডেটা ব্যবহার করে। ডেমো
          অ্যাকাউন্টের পাসওয়ার্ড বা PIN পরিবর্তন করা যায় না এবং ডেমো অ্যাডমিন শুধু
          ডেমো ডেটা দেখেন।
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
        <h2 className="text-lg font-semibold text-ink">মূল ফ্লো দেখার ছোট নির্দেশিকা</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink">
          <li>
            মালিক ১ (<code>01700000002</code>) হিসেবে লগইন করে <strong>সোহেল মিয়া</strong>-এর
            খাতা খুলুন। সেখানে ৩টি নিশ্চিত হাজিরা (৳১,৮০০), ১টি নিশ্চিত পরিশোধ (৳১,০০০)
            ও ১টি অপেক্ষমাণ হাজিরা (৳৬০০) আছে—মোট পাওনা ৳৮০০ ও অপেক্ষমাণ ৳৬০০ আলাদা দেখায়।
          </li>
          <li>
            শ্রমিক ১ (<code>01700000011</code>) হিসেবে লগইন করে হোম পাতায় বড় অঙ্কে পাওনা
            ও অপেক্ষমাণ রেকর্ড দেখুন; নিশ্চিত বা কারণসহ আপত্তি জানান।
          </li>
          <li>
            অ্যাডমিন (<code>01700000001</code>) হিসেবে লগইন করে <strong>জামাল হোসেন</strong>-এর
            খাতার অপেক্ষমাণ আপত্তি ও সংশোধন অনুরোধ নিষ্পত্তি করুন, এবং অডিট লগ দেখুন।
          </li>
          <li>
            যেকোনো খাতা থেকে <strong>প্রিন্টযোগ্য বিবরণী</strong> অথবা{" "}
            <strong>চেইন যাচাই ও শেয়ার লিংক</strong> খুলে QR তৈরি করুন ও অন্য ফোনে স্ক্যান করুন।
          </li>
        </ol>
      </section>

      <section className="khata-rule py-5">
        <h2 className="text-lg font-semibold text-ink">জানা সীমাবদ্ধতা</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
          <li>
            SMS যাচাইকরণ ছাড়া একটি মোবাইল নম্বর আসলে কার দখলে আছে তা এই অ্যাপ প্রমাণ করতে পারে না।
            রেজিস্ট্রেশন, অ্যাকাউন্ট চালু করা, রিকভারি এবং PIN নিশ্চিতকরণ—সবই সৎভাবে কোড হস্তান্তরের ওপর নির্ভর করে।
          </li>
          <li>
            অডিট চেইন ও শেয়ার লিংক শুধু আপনার কাছে থাকা আগের কোডের সাথে পরবর্তী পরিবর্তন শনাক্ত করে;
            কাজটি সত্যিই হয়েছে কি না বা কার হাতে ফোন ছিল তা প্রমাণ করে না, এবং এটি কোনো আইনি দলিল নয়।
          </li>
          <li>
            পেমেন্ট গেটওয়ে, SMS, চ্যাট, ম্যাপ বা AI ফিচার এই সংস্করণে নেই।
          </li>
        </ul>
      </section>

      <section className="py-5">
        <h2 className="text-lg font-semibold text-ink">ব্যবহৃত লাইব্রেরি ও AI তথ্য</h2>
        <p className="mt-2 text-sm text-ink">
          মূল লাইব্রেরি: Next.js 16.5.3, React 19.3.1, Prisma 6.19.0, Zod 3.24.2,
          bcryptjs 3.0.2, qrcode 1.5.4, Tailwind CSS 4.3.3, Vitest 3.2.4, TypeScript 5।
          ফন্ট: Hind Siliguri (`next/font/google`)। বিস্তারিত AI ও থার্ড-পার্টি তথ্য
          রিপোজিটরির <code>README.md</code> ও <code>AI_USAGE.md</code> ফাইলে দেওয়া আছে।
        </p>
      </section>
    </main>
  );
}
