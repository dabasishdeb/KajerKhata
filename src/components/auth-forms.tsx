"use client";

import { useActionState } from "react";
import {
  activateWorkerAction,
  changePasswordAction,
  changePinAction,
  loginAction,
  registerEmployerAction,
  type ActionState,
} from "@/app/actions/auth";

const initialState: ActionState = {};

const inputClass =
  "mt-1 block min-h-[48px] w-full border border-ink-soft bg-paper px-3 text-ink focus:border-accent-red";
const primaryButtonClass =
  "min-h-[48px] w-full bg-accent-red px-5 font-semibold text-paper hover:opacity-95 disabled:opacity-60";

function Feedback({ state }: { state: ActionState }) {
  if (state.error) {
    return (
      <p role="alert" className="border-l-2 border-accent-red pl-3 text-sm font-medium text-accent-red">
        {state.error}
      </p>
    );
  }
  if (state.success) {
    return (
      <p role="status" className="border-l-2 border-ink pl-3 text-sm font-medium text-ink">
        {state.success}
      </p>
    );
  }
  return null;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="login-phone" className="block font-medium text-ink">
          মোবাইল নম্বর
        </label>
        <input
          id="login-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="017XXXXXXXX"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="login-password" className="block font-medium text-ink">
          পাসওয়ার্ড
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </div>

      <Feedback state={state} />

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "প্রবেশ করা হচ্ছে..." : "লগইন করুন"}
      </button>
    </form>
  );
}

export function RegisterEmployerForm() {
  const [state, action, pending] = useActionState(registerEmployerAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="reg-name" className="block font-medium text-ink">
          আপনার নাম বা প্রতিষ্ঠানের নাম
        </label>
        <input
          id="reg-name"
          name="name"
          type="text"
          autoComplete="name"
          required
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="reg-phone" className="block font-medium text-ink">
          মোবাইল নম্বর
        </label>
        <input
          id="reg-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="017XXXXXXXX"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="reg-password" className="block font-medium text-ink">
          পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)
        </label>
        <input
          id="reg-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className={inputClass}
        />
      </div>

      <Feedback state={state} />

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "খাতা খোলা হচ্ছে..." : "মালিক হিসেবে অ্যাকাউন্ট খুলুন"}
      </button>
    </form>
  );
}

export function ActivateWorkerForm() {
  const [state, action, pending] = useActionState(activateWorkerAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="act-phone" className="block font-medium text-ink">
          মোবাইল নম্বর
        </label>
        <input
          id="act-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="017XXXXXXXX"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="act-code" className="block font-medium text-ink">
          মালিকের দেওয়া কোড
        </label>
        <input
          id="act-code"
          name="code"
          type="text"
          autoCapitalize="characters"
          required
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="act-password" className="block font-medium text-ink">
          নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)
        </label>
        <input
          id="act-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="act-pin" className="block font-medium text-ink">
          নতুন PIN (৪ থেকে ৬ সংখ্যা)
        </label>
        <input
          id="act-pin"
          name="pin"
          type="password"
          inputMode="numeric"
          required
          className={inputClass}
        />
      </div>

      <Feedback state={state} />

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "চালু করা হচ্ছে..." : "অ্যাকাউন্ট চালু করুন"}
      </button>
    </form>
  );
}

export function ChangePasswordForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState(changePasswordAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="pw-current" className="block font-medium text-ink">
          বর্তমান পাসওয়ার্ড
        </label>
        <input
          id="pw-current"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          disabled={disabled}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="pw-new" className="block font-medium text-ink">
          নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)
        </label>
        <input
          id="pw-new"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          disabled={disabled}
          className={inputClass}
        />
      </div>

      <Feedback state={state} />

      <button type="submit" disabled={disabled || pending} className={primaryButtonClass}>
        {pending ? "সংরক্ষণ হচ্ছে..." : "পাসওয়ার্ড পরিবর্তন করুন"}
      </button>
    </form>
  );
}

export function ChangePinForm({ disabled }: { disabled: boolean }) {
  const [state, action, pending] = useActionState(changePinAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="pin-current-pw" className="block font-medium text-ink">
          বর্তমান পাসওয়ার্ড
        </label>
        <input
          id="pin-current-pw"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          disabled={disabled}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="pin-new" className="block font-medium text-ink">
          নতুন PIN (৪ থেকে ৬ সংখ্যা)
        </label>
        <input
          id="pin-new"
          name="newPin"
          type="password"
          inputMode="numeric"
          required
          disabled={disabled}
          className={inputClass}
        />
      </div>

      <Feedback state={state} />

      <button
        type="submit"
        disabled={disabled || pending}
        className="min-h-[48px] w-full border border-accent-red bg-paper px-5 font-semibold text-accent-red disabled:opacity-60"
      >
        {pending ? "সংরক্ষণ হচ্ছে..." : "PIN পরিবর্তন করুন"}
      </button>
    </form>
  );
}
