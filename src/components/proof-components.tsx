"use client";

import { useActionState, useState } from "react";
import {
  createShareLinkAction,
  revokeShareLinkAction,
  verifyPrintedCodeAction,
  type ProofActionState,
} from "@/app/actions/proof";

const initialState: ProofActionState = {};

const inputClass =
  "mt-1 block min-h-[48px] w-full border border-ink-soft bg-paper px-3 font-mono text-sm text-ink focus:border-accent-red";
const primaryButtonClass =
  "min-h-[48px] w-full bg-accent-red px-5 font-semibold text-paper hover:opacity-95 disabled:opacity-60";
const outlineButtonClass =
  "min-h-[48px] w-full border border-ink-soft bg-paper px-4 text-sm font-medium text-ink disabled:opacity-60";

export function CreateShareLinkForm({ khataId }: { khataId: string }) {
  const [state, action, pending] = useActionState(createShareLinkAction, initialState);
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://kajerkhata.vercel.app";

  async function handleCopy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-3">
        <input type="hidden" name="khataId" value={khataId} />
        <input type="hidden" name="origin" value={origin} />
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "তৈরি হচ্ছে..." : "নতুন শেয়ার লিংক ও QR তৈরি করুন"}
        </button>
      </form>

      {state.error && (
        <p role="alert" className="border-l-2 border-accent-red pl-3 text-sm font-medium text-accent-red">
          {state.error}
        </p>
      )}

      {state.success && (
        <div role="status" className="space-y-3 border border-ink p-4 text-sm">
          <p className="font-medium text-ink">{state.success}</p>
          {state.shareUrl && (
            <div className="space-y-2">
              <p className="break-all border border-rule bg-paper p-2 font-mono text-xs text-ink">
                {state.shareUrl}
              </p>
              <button
                type="button"
                onClick={() => handleCopy(state.shareUrl!)}
                className={outlineButtonClass}
              >
                {copied ? "লিংক কপি হয়েছে" : "লিংক কপি করুন"}
              </button>
            </div>
          )}
          {state.qrDataUrl && (
            <div className="flex flex-col items-center gap-2 pt-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={state.qrDataUrl}
                alt="শেয়ার লিংকের QR কোড"
                width={220}
                height={220}
                className="border border-rule"
              />
              <p className="text-xs text-ink-soft">অন্য ফোন দিয়ে স্ক্যান করে হিসাব দেখুন</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function RevokeShareLinkButton({
  khataId,
  linkId,
}: {
  khataId: string;
  linkId: string;
}) {
  const [state, action, pending] = useActionState(revokeShareLinkAction, initialState);

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="khataId" value={khataId} />
      <input type="hidden" name="linkId" value={linkId} />
      {state.error && (
        <p role="alert" className="text-xs font-medium text-accent-red">
          {state.error}
        </p>
      )}
      {state.success && <p className="text-xs font-medium text-ink">{state.success}</p>}
      <button
        type="submit"
        disabled={pending}
        className="min-h-[48px] border border-accent-red px-4 text-sm font-semibold text-accent-red disabled:opacity-60"
      >
        {pending ? "বাতিল হচ্ছে..." : "লিংক বাতিল করুন"}
      </button>
    </form>
  );
}

export function VerifyPrintedCodeForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(verifyPrintedCodeAction, initialState);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <div>
        <label htmlFor="chain-code-input" className="block text-sm font-medium text-ink">
          প্রিন্ট করা বিবরণীর চেইন কোড দিয়ে মিলিয়ে দেখুন
        </label>
        <input
          id="chain-code-input"
          name="code"
          type="text"
          required
          minLength={12}
          maxLength={64}
          placeholder="কমপক্ষে ১২ অক্ষরের হেক্স কোড"
          className={inputClass}
        />
      </div>
      {state.error && (
        <p role="alert" className="border-l-2 border-accent-red pl-3 text-sm font-medium text-accent-red">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="border-l-2 border-ink pl-3 text-sm font-medium text-ink">
          {state.success}
        </p>
      )}
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "যাচাই হচ্ছে..." : "কোড যাচাই করুন"}
      </button>
    </form>
  );
}
