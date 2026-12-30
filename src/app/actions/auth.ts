"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  activateWorker,
  changePassword,
  changePin,
  deleteSession,
  homePathForRole,
  loginUser,
  registerEmployer,
} from "@/lib/auth";
import { AppError } from "@/lib/errors";
import {
  clearSessionCookie,
  getClientIp,
  getCurrentUser,
  getRawSessionToken,
  setSessionCookie,
} from "@/lib/session-cookie";

export interface ActionState {
  error?: string;
  success?: string;
}

function toErrorMessage(err: unknown): string {
  if (err instanceof AppError) return err.message;
  return "একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।";
}

export async function registerEmployerAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let redirectTo: string;
  try {
    const ip = await getClientIp();
    const { user, token, expiresAt } = await registerEmployer(
      prisma,
      {
        name: String(formData.get("name") ?? ""),
        phone: String(formData.get("phone") ?? ""),
        password: String(formData.get("password") ?? ""),
      },
      ip,
      new Date(),
    );
    await setSessionCookie(token, expiresAt);
    redirectTo = homePathForRole(user.role);
  } catch (err) {
    return { error: toErrorMessage(err) };
  }
  redirect(redirectTo);
}

export async function loginAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let redirectTo: string;
  try {
    const ip = await getClientIp();
    const { user, token, expiresAt } = await loginUser(
      prisma,
      {
        phone: String(formData.get("phone") ?? ""),
        password: String(formData.get("password") ?? ""),
      },
      ip,
      new Date(),
    );
    await setSessionCookie(token, expiresAt);
    redirectTo = homePathForRole(user.role);
  } catch (err) {
    return { error: toErrorMessage(err) };
  }
  redirect(redirectTo);
}

export async function activateWorkerAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  let redirectTo: string;
  try {
    const ip = await getClientIp();
    const { user, token, expiresAt } = await activateWorker(
      prisma,
      {
        phone: String(formData.get("phone") ?? ""),
        code: String(formData.get("code") ?? ""),
        password: String(formData.get("password") ?? ""),
        pin: String(formData.get("pin") ?? ""),
      },
      ip,
      new Date(),
    );
    await setSessionCookie(token, expiresAt);
    redirectTo = homePathForRole(user.role);
  } catch (err) {
    return { error: toErrorMessage(err) };
  }
  redirect(redirectTo);
}

export async function changePasswordAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { error: "প্রথমে লগইন করুন।" };
    }
    await changePassword(
      prisma,
      user,
      {
        currentPassword: String(formData.get("currentPassword") ?? ""),
        newPassword: String(formData.get("newPassword") ?? ""),
      },
      new Date(),
    );
    return { success: "পাসওয়ার্ড পরিবর্তন হয়েছে।" };
  } catch (err) {
    return { error: toErrorMessage(err) };
  }
}

export async function changePinAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { error: "প্রথমে লগইন করুন।" };
    }
    await changePin(
      prisma,
      user,
      {
        currentPassword: String(formData.get("currentPassword") ?? ""),
        newPin: String(formData.get("newPin") ?? ""),
      },
      new Date(),
    );
    return { success: "PIN পরিবর্তন হয়েছে এবং লক থাকলে খুলে দেওয়া হয়েছে।" };
  } catch (err) {
    return { error: toErrorMessage(err) };
  }
}

export async function logoutAction(): Promise<void> {
  const token = await getRawSessionToken();
  await deleteSession(prisma, token);
  await clearSessionCookie();
  redirect("/login");
}
