"use client";

import { useActionState, useState } from "react";
import {
  disputeRecordAction,
  disputeWithPinAction,
  issueRecoveryAction,
  redeemRecoveryAction,
  requestCorrectionAction,
  resolveCorrectionAction,
  resolveDisputeAction,
  type Phase4ActionState,
} from "@/app/actions/phase4";

const initialState: Phase4ActionState = {};

const inputClass =
  "mt-1 block min-h-[48px] w-full border border-ink-soft bg-paper px-3 text-ink focus:border-accent-red";
const primaryButtonClass =
  "min-h-[48px] w-full bg-accent-red px-5 font-semibold text-paper hover:opacity-95 disabled:opacity-60";
const outlineRedButtonClass =
  "min-h-[48px] w-full border border-accent-red bg-paper px-4 text-sm font-semibold text-accent-red disabled:opacity-60";
const outlineInkButtonClass =
  "min-h-[48px] w-full border border-ink-soft bg-paper px-4 text-sm font-medium text-ink disabled:opacity-60";

function Feedback({ state }: { state: Phase4ActionState }) {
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
        {state.recoveryCode && (
          <p className="mt-2 border border-ink px-3 py-2 text-lg font-bold tracking-wider text-ink">
            কোড: <code>{state.recoveryCode}</code>
          </p>
        )}
      </div>
    );
  }
  return null;
}

export function DisputeForm({
  khataId,
  recordType,
  recordId,
}: {
  khataId: string;
  recordType: "WORK_DAY" | "PAYMENT";
  recordId: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(disputeRecordAction, initialState);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={outlineRedButtonClass}
      >
        আপত্তি জানান
      </button>
    );
  }

  return (
    <form action={action} className="w-full space-y-3 border border-accent-red p-3">
      <input type="hidden" name="khataId" value={khataId} />
      <input type="hidden" name="recordType" value={recordType} />
      <input type="hidden" name="recordId" value={recordId} />
      <div>
        <label htmlFor={`disp-reason-${recordId}`} className="block text-sm font-medium text-ink">
          আপত্তির কারণ লিখুন
        </label>
        <input
          id={`disp-reason-${recordId}`}
          name="reason"
          type="text"
          required
          minLength={3}
          maxLength={300}
          placeholder="যেমন: এই তারিখে আমি কাজ করিনি"
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "পাঠানো হচ্ছে..." : "আপত্তি জমা দিন"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={outlineInkButtonClass}>
          বন্ধ করুন
        </button>
      </div>
    </form>
  );
}

export function WorkerPinDisputeForm({
  khataId,
  recordType,
  recordId,
}: {
  khataId: string;
  recordType: "WORK_DAY" | "PAYMENT";
  recordId: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(disputeWithPinAction, initialState);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={outlineRedButtonClass}
      >
        শ্রমিকের PIN দিয়ে আপত্তি জানান
      </button>
    );
  }

  return (
    <form action={action} className="w-full space-y-3 border border-accent-red p-3">
      <input type="hidden" name="khataId" value={khataId} />
      <input type="hidden" name="recordType" value={recordType} />
      <input type="hidden" name="recordId" value={recordId} />
      <div>
        <label htmlFor={`pin-disp-reason-${recordId}`} className="block text-sm font-medium text-ink">
          আপত্তির কারণ
        </label>
        <input
          id={`pin-disp-reason-${recordId}`}
          name="reason"
          type="text"
          required
          minLength={3}
          maxLength={300}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`pin-disp-code-${recordId}`} className="block text-sm font-medium text-ink">
          শ্রমিকের PIN দিন
        </label>
        <input
          id={`pin-disp-code-${recordId}`}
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
          {pending ? "নথিভুক্ত হচ্ছে..." : "PIN দিয়ে আপত্তি জমা দিন"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={outlineInkButtonClass}>
          বন্ধ করুন
        </button>
      </div>
    </form>
  );
}

export function RequestCorrectionForm({
  khataId,
  targetType,
  targetId,
  originalAmountTaka,
}: {
  khataId: string;
  targetType: "WORK_DAY" | "PAYMENT";
  targetId: string;
  originalAmountTaka: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(requestCorrectionAction, initialState);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={outlineInkButtonClass}
      >
        সংশোধনের অনুরোধ করুন
      </button>
    );
  }

  return (
    <form action={action} className="w-full space-y-3 border border-rule p-3">
      <input type="hidden" name="khataId" value={khataId} />
      <input type="hidden" name="targetType" value={targetType} />
      <input type="hidden" name="targetId" value={targetId} />
      <p className="text-xs text-ink-soft">
        মূল রেকর্ড মুছে যাবে না; অ্যাডমিন অনুমোদন করলে আলাদা সংশোধন রেকর্ড যুক্ত হবে।
      </p>
      <div>
        <label htmlFor={`corr-amt-${targetId}`} className="block text-sm font-medium text-ink">
          সঠিক পরিমাণ কত হবে? (বর্তমান: ৳{originalAmountTaka})
        </label>
        <input
          id={`corr-amt-${targetId}`}
          name="proposedAmount"
          type="text"
          inputMode="decimal"
          required
          placeholder="৩০০"
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor={`corr-reason-${targetId}`} className="block text-sm font-medium text-ink">
          সংশোধনের কারণ
        </label>
        <input
          id={`corr-reason-${targetId}`}
          name="reason"
          type="text"
          required
          minLength={3}
          maxLength={300}
          placeholder="যেমন: অর্ধেক দিন কাজ হয়েছে"
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "পাঠানো হচ্ছে..." : "অনুরোধ পাঠান"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={outlineInkButtonClass}>
          বন্ধ করুন
        </button>
      </div>
    </form>
  );
}

export function ResolveDisputeForm({
  khataId,
  recordType,
  recordId,
}: {
  khataId: string;
  recordType: "WORK_DAY" | "PAYMENT";
  recordId: string;
}) {
  const [state, action, pending] = useActionState(resolveDisputeAction, initialState);

  return (
    <form action={action} className="space-y-3 pt-2">
      <input type="hidden" name="khataId" value={khataId} />
      <input type="hidden" name="recordType" value={recordType} />
      <input type="hidden" name="recordId" value={recordId} />
      <div>
        <label htmlFor={`res-note-${recordId}`} className="block text-sm font-medium text-ink">
          নিষ্পত্তির মন্তব্য (ঐচ্ছিক)
        </label>
        <input
          id={`res-note-${recordId}`}
          name="resolutionNote"
          type="text"
          maxLength={300}
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          name="decision"
          value="CONFIRMED"
          disabled={pending}
          className={primaryButtonClass}
        >
          নিশ্চিত হিসেবে নিষ্পত্তি
        </button>
        <button
          type="submit"
          name="decision"
          value="REJECTED"
          disabled={pending}
          className={outlineRedButtonClass}
        >
          প্রত্যাখ্যান করুন
        </button>
      </div>
    </form>
  );
}

export function ResolveCorrectionForm({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState(resolveCorrectionAction, initialState);

  return (
    <form action={action} className="space-y-3 pt-2">
      <input type="hidden" name="requestId" value={requestId} />
      <div>
        <label htmlFor={`corr-note-${requestId}`} className="block text-sm font-medium text-ink">
          মন্তব্য (ঐচ্ছিক)
        </label>
        <input
          id={`corr-note-${requestId}`}
          name="resolutionNote"
          type="text"
          maxLength={300}
          className={inputClass}
        />
      </div>
      <Feedback state={state} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="submit"
          name="decision"
          value="APPROVED"
          disabled={pending}
          className={primaryButtonClass}
        >
          অনুমোদন করুন
        </button>
        <button
          type="submit"
          name="decision"
          value="REJECTED"
          disabled={pending}
          className={outlineRedButtonClass}
        >
          প্রত্যাখ্যান করুন
        </button>
      </div>
    </form>
  );
}

const ROLE_BN: Record<string, string> = {
  EMPLOYER: "মালিক",
  WORKER: "শ্রমিক",
  ADMIN: "অ্যাডমিন",
};

export function IssueRecoveryForm({
  users,
  disabled,
}: {
  users: ReadonlyArray<{ id: string; name: string; phone: string; role: string }>;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(issueRecoveryAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="rec-user" className="block font-medium text-ink">
          ব্যবহারকারী নির্বাচন করুন
        </label>
        <select
          id="rec-user"
          name="userId"
          required
          disabled={disabled || users.length === 0}
          className={inputClass}
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} ({u.phone}) · {ROLE_BN[u.role] ?? u.role}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="rec-purpose" className="block font-medium text-ink">
          কোডের ধরন
        </label>
        <select
          id="rec-purpose"
          name="purpose"
          required
          disabled={disabled}
          className={inputClass}
        >
          <option value="PASSWORD_RECOVERY">পাসওয়ার্ড রিকভারি</option>
          <option value="PIN_RECOVERY">PIN রিকভারি ও লক খোলা</option>
        </select>
      </div>

      <Feedback state={state} />

      <button
        type="submit"
        disabled={disabled || pending || users.length === 0}
        className={primaryButtonClass}
      >
        {pending ? "কোড তৈরি হচ্ছে..." : "রিকভারি কোড ইস্যু করুন"}
      </button>
    </form>
  );
}

export function RedeemRecoveryForm() {
  const [purpose, setPurpose] = useState<"PASSWORD_RECOVERY" | "PIN_RECOVERY">(
    "PASSWORD_RECOVERY",
  );
  const [state, action, pending] = useActionState(redeemRecoveryAction, initialState);

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="red-purpose" className="block font-medium text-ink">
          কী রিসেট করবেন?
        </label>
        <select
          id="red-purpose"
          name="purpose"
          value={purpose}
          onChange={(e) =>
            setPurpose(
              e.target.value === "PIN_RECOVERY" ? "PIN_RECOVERY" : "PASSWORD_RECOVERY",
            )
          }
          className={inputClass}
        >
          <option value="PASSWORD_RECOVERY">পাসওয়ার্ড</option>
          <option value="PIN_RECOVERY">PIN (লক থাকলে খুলে যাবে)</option>
        </select>
      </div>

      <div>
        <label htmlFor="red-phone" className="block font-medium text-ink">
          মোবাইল নম্বর
        </label>
        <input
          id="red-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          required
          placeholder="017XXXXXXXX"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="red-code" className="block font-medium text-ink">
          অ্যাডমিনের দেওয়া রিকভারি কোড
        </label>
        <input
          id="red-code"
          name="code"
          type="text"
          autoCapitalize="characters"
          required
          className={inputClass}
        />
      </div>

      {purpose === "PASSWORD_RECOVERY" ? (
        <div>
          <label htmlFor="red-pw" className="block font-medium text-ink">
            নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)
          </label>
          <input
            id="red-pw"
            name="newPassword"
            type="password"
            minLength={8}
            required
            className={inputClass}
          />
        </div>
      ) : (
        <div>
          <label htmlFor="red-pin" className="block font-medium text-ink">
            নতুন PIN (৪ থেকে ৬ সংখ্যা)
          </label>
          <input
            id="red-pin"
            name="newPin"
            type="password"
            inputMode="numeric"
            required
            className={inputClass}
          />
        </div>
      )}

      <Feedback state={state} />

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "সংরক্ষণ হচ্ছে..." : "রিসেট করুন"}
      </button>
    </form>
  );
}

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print min-h-[48px] bg-accent-red px-5 font-semibold text-paper hover:opacity-95"
    >
      বিবরণী প্রিন্ট করুন
    </button>
  );
}
