"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { checkPrintedCodeOnShare, createShareLink, revokeShareLink } from "@/lib/proof";
import { getClientIp, getCurrentUser } from "@/lib/session-cookie";

export interface ProofActionState {
  error?: string;
  success?: string;
  shareUrl?: string;
  qrDataUrl?: string;
}

function toMessage(err: unknown): string {
  if (err instanceof AppError) return err.message;
  return "একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।";
}

export async function createShareLinkAction(
  _prev: ProofActionState,
  formData: FormData,
): Promise<ProofActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    const { token } = await createShareLink(prisma, user, khataId, new Date());
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "kajerkhata.vercel.app";
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    const safeProto = proto === "http" && host.startsWith("localhost") ? "http" : "https";
    const safeOrigin = `${safeProto}://${host.replace(/[^a-zA-Z0-9.\-:]/g, "")}`;
    const shareUrl = `${safeOrigin}/s/${token}`;

    const QRCode = (await import("qrcode")).default;
    const qrDataUrl = await QRCode.toDataURL(shareUrl, {
      margin: 2,
      width: 220,
      color: { dark: "#1B1F2A", light: "#FFFFFF" },
    });

    revalidatePath(`/khatas/${khataId}/share`);
    return {
      success: "নতুন শেয়ার লিংক তৈরি হয়েছে (মেয়াদ ৯০ দিন)। এই লিংক ও QR এখনই সংরক্ষণ করুন।",
      shareUrl,
      qrDataUrl,
    };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function revokeShareLinkAction(
  _prev: ProofActionState,
  formData: FormData,
): Promise<ProofActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");
    const linkId = String(formData.get("linkId") ?? "");

    await revokeShareLink(prisma, user, khataId, linkId, new Date());
    revalidatePath(`/khatas/${khataId}/share`);
    return { success: "শেয়ার লিংকটি বাতিল করা হয়েছে। এখন এটি আর খুলবে না।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function verifyPrintedCodeAction(
  _prev: ProofActionState,
  formData: FormData,
): Promise<ProofActionState> {
  try {
    const ip = await getClientIp();
    const res = await checkPrintedCodeOnShare(
      prisma,
      {
        token: String(formData.get("token") ?? ""),
        code: String(formData.get("code") ?? ""),
      },
      ip,
      new Date(),
    );

    if (!res.found) {
      return {
        error: "এই কোডটি এই খাতার ইতিহাসে পাওয়া যায়নি। কাগজের বিবরণীটি মিলিয়ে দেখুন।",
      };
    }

    return {
      success: res.isLatest
        ? "হ্যাঁ, এই কোডটি এই খাতার সর্বশেষ রেকর্ডের সাথে হুবহু মিলেছে।"
        : "হ্যাঁ, এই কোডটি এই খাতার আগের ইতিহাসে আছে (পরে নতুন রেকর্ড যুক্ত হয়েছে)।",
    };
  } catch (err) {
    return { error: toMessage(err) };
  }
}
