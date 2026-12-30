"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  addWorkerOrLink,
  cancelRecord,
  confirmRecord,
  confirmRecordWithWorkerPin,
  createPayment,
  createWorkDay,
  reissueActivationCode,
  respondKhataLink,
  updateDailyRate,
} from "@/lib/khata";
import { getCurrentUser } from "@/lib/session-cookie";

export interface KhataActionState {
  error?: string;
  success?: string;
  activationCode?: string;
  khataId?: string;
}

function toMessage(err: unknown): string {
  if (err instanceof AppError) return err.message;
  return "একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।";
}

function revalidateKhataPaths(khataId?: string) {
  revalidatePath("/employer");
  revalidatePath("/worker");
  if (khataId) {
    revalidatePath(`/employer/khatas/${khataId}`);
    revalidatePath(`/worker/khatas/${khataId}`);
  }
}

export async function addWorkerAction(
  _prev: KhataActionState,
  formData: FormData,
): Promise<KhataActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };

    const result = await addWorkerOrLink(
      prisma,
      user,
      {
        name: String(formData.get("name") ?? ""),
        phone: String(formData.get("phone") ?? ""),
        dailyRate: String(formData.get("dailyRate") ?? ""),
      },
      new Date(),
    );

    revalidateKhataPaths(result.khataId);

    if (result.mode === "LINK_REQUESTED") {
      return {
        success:
          "এই নম্বরে আগেই শ্রমিক অ্যাকাউন্ট আছে। যুক্ত করার অনুরোধ পাঠানো হয়েছে—শ্রমিক গ্রহণ করলে তাঁর নাম ও খাতা সক্রিয় হবে।",
        khataId: result.khataId,
      };
    }

    return {
      success: "নতুন শ্রমিক ও খাতা যোগ হয়েছে। নিচের কোডটি শ্রমিককে দিন।",
      activationCode: result.activationCode,
      khataId: result.khataId,
    };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function reissueCodeAction(
  _prev: KhataActionState,
  formData: FormData,
): Promise<KhataActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    const { activationCode } = await reissueActivationCode(prisma, user, khataId, new Date());
    revalidateKhataPaths(khataId);

    return {
      success: "নতুন অ্যাক্টিভেশন কোড তৈরি হয়েছে। আগের কোডটি বাতিল হয়েছে।",
      activationCode,
    };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function respondKhataLinkAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  const khataId = String(formData.get("khataId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (decision !== "ACCEPT" && decision !== "REJECT") return;

  await respondKhataLink(prisma, user, khataId, decision, new Date());
  revalidateKhataPaths(khataId);
}

export async function updateDailyRateAction(
  _prev: KhataActionState,
  formData: FormData,
): Promise<KhataActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await updateDailyRate(
      prisma,
      user,
      {
        khataId,
        dailyRate: String(formData.get("dailyRate") ?? ""),
      },
      new Date(),
    );
    revalidateKhataPaths(khataId);
    return { success: "নতুন দৈনিক মজুরি সংরক্ষণ হয়েছে। আগের হাজিরার হিসাব অপরিবর্তিত থাকবে।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function createWorkDayAction(
  _prev: KhataActionState,
  formData: FormData,
): Promise<KhataActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await createWorkDay(
      prisma,
      user,
      {
        khataId,
        workDate: String(formData.get("workDate") ?? ""),
        note: String(formData.get("note") ?? ""),
      },
      new Date(),
    );
    revalidateKhataPaths(khataId);
    return { success: "হাজিরা যোগ হয়েছে। অন্য পক্ষ নিশ্চিত করলে পাওনায় যুক্ত হবে।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function createPaymentAction(
  _prev: KhataActionState,
  formData: FormData,
): Promise<KhataActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await createPayment(
      prisma,
      user,
      {
        khataId,
        paymentDate: String(formData.get("paymentDate") ?? ""),
        amount: String(formData.get("amount") ?? ""),
        note: String(formData.get("note") ?? ""),
      },
      new Date(),
    );
    revalidateKhataPaths(khataId);
    return { success: "পরিশোধ যোগ হয়েছে। অন্য পক্ষ নিশ্চিত করলে হিসাবে যুক্ত হবে।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function confirmRecordAction(
  _prev: KhataActionState,
  formData: FormData,
): Promise<KhataActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await confirmRecord(
      prisma,
      user,
      {
        khataId,
        recordType: String(formData.get("recordType") ?? ""),
        recordId: String(formData.get("recordId") ?? ""),
      },
      new Date(),
    );
    revalidateKhataPaths(khataId);
    return { success: "রেকর্ড নিশ্চিত করা হয়েছে।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function confirmWithPinAction(
  _prev: KhataActionState,
  formData: FormData,
): Promise<KhataActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await confirmRecordWithWorkerPin(
      prisma,
      user,
      {
        khataId,
        recordType: String(formData.get("recordType") ?? ""),
        recordId: String(formData.get("recordId") ?? ""),
        pin: String(formData.get("pin") ?? ""),
      },
      new Date(),
    );
    revalidateKhataPaths(khataId);
    return { success: "শ্রমিকের PIN দিয়ে রেকর্ড নিশ্চিত করা হয়েছে।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}

export async function cancelRecordAction(
  _prev: KhataActionState,
  formData: FormData,
): Promise<KhataActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) return { error: "প্রথমে লগইন করুন।" };
    const khataId = String(formData.get("khataId") ?? "");

    await cancelRecord(
      prisma,
      user,
      {
        khataId,
        recordType: String(formData.get("recordType") ?? ""),
        recordId: String(formData.get("recordId") ?? ""),
      },
      new Date(),
    );
    revalidateKhataPaths(khataId);
    return { success: "অপেক্ষমাণ রেকর্ডটি বাতিল করা হয়েছে।" };
  } catch (err) {
    return { error: toMessage(err) };
  }
}
