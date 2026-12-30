import type { Metadata } from "next";
import { Hind_Siliguri } from "next/font/google";
import "./globals.css";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

export const metadata: Metadata = {
  title: "কাজের খাতা — উভয় পক্ষের নিশ্চিত করা হাজিরা ও মজুরির খাতা",
  description:
    "দিনমজুর ও অনিয়মিত কর্মীদের কাজের দিন ও পাওনা মজুরির লিখিত ও উভয় পক্ষের নিশ্চিত করা হিসাব।",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" className={hindSiliguri.variable}>
      <body className="min-h-screen bg-paper text-ink antialiased">
        <div className="mx-auto min-h-screen max-w-2xl px-4 py-6 sm:px-6">
          {children}
        </div>
      </body>
    </html>
  );
}
