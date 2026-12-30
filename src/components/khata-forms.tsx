"use client";

import { useActionState, useState } from "react";
import {
  addWorkerAction,
  cancelRecordAction,
  confirmRecordAction,
  confirmWithPinAction,
  createPaymentAction,
  createWorkDayAction,
  reissueCodeAction,
  updateDailyRateAction,
  type KhataActionState,
} from "@/app/actions/khata";

const initialState: KhataActionState = {};

const inputClass =
  "mt-1 block min-h-[48px] w-full border border-ink-soft bg-paper px-3 text-ink focus:border-accent-red";
const primaryButtonClass =
  "min-h-[48px] w-full bg-accent-red px-5 font-semibold text-paper hover:opacity-95 disabled:opacity-60";
const secondaryButtonClass =
  "min-h-[48px] w-full border border-ink-soft bg-paper px-5 font-medium text-ink hover:border-ink disabled:opacity-60";

function Feedback({ state }: { state: KhataActionState }) {
  if (state.error) {
    return (
      <p
        role="alert"
        className="border-l-2 border-accent-red pl-3 text-sm font-medium text-accent-red"
      >
        {state.error}
      </p>
    );
  }
  if (state.success) {
    return (
      <div role="status" className="border-l-2 border-ink pl-3 text-sm text-ink">
        <p className="font-medium">{state.success}</p>
        {state.activationCode && (
          <p className="mt-2 border border-ink px-3 py-2 text-lg font-bold tracking-wider text-ink">
            কোড: <code>{state.activationCode}</code>
          </p>
        )}
      </div>
    );
  }
  return null;
}

export function AddWorkerForm() {
  const [state, action, pending] = useActionState(addWorkerAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="w-name" className="block font-medium text-ink">
          শ্রমিকের নাম
        </label>
        <input id="w-name" name="name" type="text" required className={inputClass} />
      </div>

      <div>
        <label htmlFor="w-phone" className="block font-medium text-ink">
          মোবাইল নম্বর
        </label>
        <input
          id="w-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          required
          placeholder="017XXXXXXXX"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="w-rate" className="block font-medium text-ink">
          দৈনিক মজুরি (টাকা)
        </label>
        <input
          id="w-rate"
          name="dailyRate"
          type="text"
          inputMode="decimal"
          required
          placeholder="৬০০"
          className={inputClass}
        />
      </div>

      <Feedback state={state} />

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "যোগ করা হচ্ছে..." : "শ্রমিক যোগ করুন"}
      </button>
    </form>
  );
}

export function ReissueCodeForm({ khataId }: { khataId: string }) {
  const [state, action, pending] = useActionState(reissueCodeAction, initialState);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="khataId" value={khataId} />
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={secondaryButtonClass}>
        {pending ? "কোড তৈরি হচ্ছে..." : "নতুন অ্যাক্টিভেশন কোড দিন"}
      </button>
    </form>
  );
}

export function UpdateDailyRateForm({
  khataId,
  currentRateTaka,
}: {
  khataId: string;
  currentRateTaka: string;
}) {
  const [state, action, pending] = useActionState(updateDailyRateAction, initialState);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="khataId" value={khataId} />
      <div>
        <label htmlFor={`rate-${khataId}`} className="block font-medium text-ink">
          নতুন দৈনিক মজুরি (টাকা)
        </label>
        <input
          id={`rate-${khataId}`}
          name="dailyRate"
          type="text"
          inputMode="decimal"
          defaultValue={currentRateTaka}
          required
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={secondaryButtonClass}>
        {pending ? "সংরক্ষণ হচ্ছে..." : "দৈনিক মজুরি পরিবর্তন করুন"}
      </button>
    </form>
  );
}

export function AddWorkDayForm({
  khataId,
  defaultDate,
  dailyRateDisplay,
}: {
  khataId: string;
  defaultDate: string;
  dailyRateDisplay: string;
}) {
  const [state, action, pending] = useActionState(createWorkDayAction, initialState);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="khataId" value={khataId} />
      <p className="text-sm text-ink-soft">বর্তমান দৈনিক মজুরি: {dailyRateDisplay}</p>
      <div>
        <label htmlFor={`wd-date-${khataId}`} className="block font-medium text-ink">
          কাজের তারিখ
        </label>
        <input
          id={`wd-date-${khataId}`}
          name="workDate"
          type="date"
          defaultValue={defaultDate}
          required
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`wd-note-${khataId}`} className="block font-medium text-ink">
          বিবরণ (ঐচ্ছিক)
        </label>
        <input
          id={`wd-note-${khataId}`}
          name="note"
          type="text"
          maxLength={200}
          placeholder="যেমন: মাটি কাটার কাজ"
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "হাজিরা লেখা হচ্ছে..." : "হাজিরা যোগ করুন"}
      </button>
    </form>
  );
}

export function AddPaymentForm({
  khataId,
  defaultDate,
}: {
  khataId: string;
  defaultDate: string;
}) {
  const [state, action, pending] = useActionState(createPaymentAction, initialState);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="khataId" value={khataId} />
      <div>
        <label htmlFor={`pay-date-${khataId}`} className="block font-medium text-ink">
          পরিশোধের তারিখ
        </label>
        <input
          id={`pay-date-${khataId}`}
          name="paymentDate"
          type="date"
          defaultValue={defaultDate}
          required
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`pay-amount-${khataId}`} className="block font-medium text-ink">
          টাকার পরিমাণ
        </label>
        <input
          id={`pay-amount-${khataId}`}
          name="amount"
          type="text"
          inputMode="decimal"
          required
          placeholder="১০০০"
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`pay-note-${khataId}`} className="block font-medium text-ink">
          বিবরণ (ঐচ্ছিক)
        </label>
        <input
          id={`pay-note-${khataId}`}
          name="note"
          type="text"
          maxLength={200}
          placeholder="যেমন: নগদ পরিশোধ"
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={secondaryButtonClass}>
        {pending ? "লেখা হচ্ছে..." : "পরিশোধ যোগ করুন"}
      </button>
    </form>
  );
}

export function RecordConfirmButton({
  khataId,
  recordType,
  recordId,
  label = "নিশ্চিত করুন",
}: {
  khataId: string;
  recordType: "WORK_DAY" | "PAYMENT";
  recordId: string;
  label?: string;
}) {
  const [state, action, pending] = useActionState(confirmRecordAction, initialState);

  return (
    <form action={action} className="w-full space-y-2">
      <input type="hidden" name="khataId" value={khataId} />
      <input type="hidden" name="recordType" value={recordType} />
      <input type="hidden" name="recordId" value={recordId} />
      <Feedback state={state} />
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "নিশ্চিত হচ্ছে..." : label}
      </button>
    </form>
  );
}

export function RecordCancelButton({
  khataId,
  recordType,
  recordId,
}: {
  khataId: string;
  recordType: "WORK_DAY" | "PAYMENT";
  recordId: string;
}) {
  const [state, action, pending] = useActionState(cancelRecordAction, initialState);

  return (
    <form action={action} className="w-full space-y-2">
      <input type="hidden" name="khataId" value={khataId} />
      <input type="hidden" name="recordType" value={recordType} />
      <input type="hidden" name="recordId" value={recordId} />
      <Feedback state={state} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-[48px] w-full border border-accent-red bg-paper px-4 text-sm font-semibold text-accent-red disabled:opacity-60"
      >
        {pending ? "বাতিল হচ্ছে..." : "বাতিল করুন"}
      </button>
    </form>
  );
}

export function WorkerPinConfirmForm({
  khataId,
  recordType,
  recordId,
}: {
  khataId: string;
  recordType: "WORK_DAY" | "PAYMENT";
  recordId: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(confirmWithPinAction, initialState);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-[48px] w-full border border-ink bg-paper px-4 text-sm font-semibold text-ink"
      >
        শ্রমিকের PIN দিয়ে নিশ্চিত করুন
      </button>
    );
  }

  return (
    <form action={action} className="w-full space-y-3 border border-rule p-3">
      <input type="hidden" name="khataId" value={khataId} />
      <input type="hidden" name="recordType" value={recordType} />
      <input type="hidden" name="recordId" value={recordId} />
      <div>
        <label
          htmlFor={`pin-${recordId}`}
          className="block text-sm font-medium text-ink"
        >
          শ্রমিকের PIN দিন (ভুল ৫ বারে লক হবে)
        </label>
        <input
          id={`pin-${recordId}`}
          name="pin"
          type="password"
          inputMode="numeric"
          required
          autoComplete="off"
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "যাচাই হচ্ছে..." : "PIN দিয়ে নিশ্চিত করুন"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-[48px] border border-ink-soft px-4 text-sm text-ink"
        >
          বন্ধ করুন
        </button>
      </div>
    </form>
  );
}
