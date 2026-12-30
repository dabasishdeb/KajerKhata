"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  disputeRecord,
  disputeRecordWithWorkerPin,
  issueRecoveryCode,
  redeemRecoveryCode,
  requestCorrection,
  resolveCorrectionRequest,
  resolveDispute,
} from "@/lib/phase4";
import { getClientIp, getCurrentUser } from "@/lib/session-cookie";

export interface Phase4ActionState {
  error?: string;
  success?: string;
  recoveryCode?: string;
}

function toMessage(err: unknown): string {
  if (err instanceof AppError) return err.message;
  return "একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।";
}

function revalidateAll(khataId?: string) {
  revalidatePath("/employer");
  revalidatePath("/worker");
  revalidatePath("/admin");
  revalidatePath("/admin/audit");
  if (khataId) {
    revalidatePath(`/employer/khatas/${khataId}`);
    revalidatePath(`/worker/khatas/${khataId}`);
    revalidatePath(`/khatas/${khataId}/statement`);
  }
}

export async function disputeRecordAction(
  _prev: Phase4ActionState,
  formData: FormData,
): Promise<Phase4ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await disputeRecord(
      prisma,
      user,
      {
        khataId,
        recordType: String(formData.get("recordType") ?? ""),
        recordId: String(formData.get("recordId") ?? ""),
        reason: String(formData.get("reason") ?? ""),
      },
      new Date(),
    );
    revalidateAll(khataId);
    return { success: "আপত্তি জানানো হয়েছে। অ্যাডমিন এটি নিষ্পত্তি করবেন।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function disputeWithPinAction(
  _prev: Phase4ActionState,
  formData: FormData,
): Promise<Phase4ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await disputeRecordWithWorkerPin(
      prisma,
      user,
      {
        khataId,
        recordType: String(formData.get("recordType") ?? ""),
        recordId: String(formData.get("recordId") ?? ""),
        reason: String(formData.get("reason") ?? ""),
        pin: String(formData.get("pin") ?? ""),
      },
      new Date(),
    );
    revalidateAll(khataId);
    return { success: "শ্রমিকের PIN দিয়ে আপত্তি নথিভুক্ত হয়েছে। অ্যাডমিন এটি নিষ্পত্তি করবেন।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function resolveDisputeAction(
  _prev: Phase4ActionState,
  formData: FormData,
): Promise<Phase4ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await resolveDispute(
      prisma,
      user,
      {
        khataId,
        recordType: String(formData.get("recordType") ?? ""),
        recordId: String(formData.get("recordId") ?? ""),
        decision: String(formData.get("decision") ?? ""),
        resolutionNote: String(formData.get("resolutionNote") ?? ""),
      },
      new Date(),
    );
    revalidateAll(khataId);
    return { success: "আপত্তিটি নিষ্পত্তি করা হয়েছে।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function requestCorrectionAction(
  _prev: Phase4ActionState,
  formData: FormData,
): Promise<Phase4ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await requestCorrection(
      prisma,
      user,
      {
        khataId,
        targetType: String(formData.get("targetType") ?? ""),
        targetId: String(formData.get("targetId") ?? ""),
        proposedAmount: String(formData.get("proposedAmount") ?? ""),
        reason: String(formData.get("reason") ?? ""),
      },
      new Date(),
    );
    revalidateAll(khataId);
    return { success: "সংশোধনের অনুরোধ পাঠানো হয়েছে। অ্যাডমিন অনুমোদন করলে নতুন সংশোধন রেকর্ড যুক্ত হবে।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function resolveCorrectionAction(
  _prev: Phase4ActionState,
  formData: FormData,
): Promise<Phase4ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };

    await resolveCorrectionRequest(
      prisma,
      user,
      {
        requestId: String(formData.get("requestId") ?? ""),
        decision: String(formData.get("decision") ?? ""),
        resolutionNote: String(formData.get("resolutionNote") ?? ""),
      },
      new Date(),
    );
    revalidateAll();
    return { success: "সংশোধন অনুরোধটি নিষ্পত্তি করা হয়েছে।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function issueRecoveryAction(
  _prev: Phase4ActionState,
  formData: FormData,
): Promise<Phase4ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };

    const { recoveryCode, targetName } = await issueRecoveryCode(
      prisma,
      user,
      {
        userId: String(formData.get("userId") ?? ""),
        purpose: String(formData.get("purpose") ?? ""),
      },
      new Date(),
    );
    revalidatePath("/admin/audit");
    return {
      success: `${targetName}-এর জন্য রিকভারি কোড তৈরি হয়েছে (মেয়াদ ২৪ ঘণ্টা)।`,
      recoveryCode,
    };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function redeemRecoveryAction(
  _prev: Phase4ActionState,
  formData: FormData,
): Promise<Phase4ActionState> {
  try {
    const ip = await getClientIp();
    const purpose = String(formData.get("purpose") ?? "PASSWORD_RECOVERY");

    await redeemRecoveryCode(
      prisma,
      {
        phone: String(formData.get("phone") ?? ""),
        code: String(formData.get("code") ?? ""),
        purpose,
        newPassword: String(formData.get("newPassword") ?? ""),
        newPin: String(formData.get("newPin") ?? ""),
      },
      ip,
      new Date(),
    );
    return {
      success:
        purpose === "PASSWORD_RECOVERY"
          ? "পাসওয়ার্ড পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।"
          : "PIN রিসেট হয়েছে ও লক খুলে দেওয়া হয়েছে।",
    };
  } catch (err) {
    return { error: toMessage(err) };
  }
}
