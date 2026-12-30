export type MarkState = "CONFIRMED" | "PENDING" | "DISPUTED" | "INACTIVE";

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 8.5L6.5 12L13 4.5" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 3.5V9" />
      <circle cx="8" cy="12" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

function SingleStamp({ label, state }: { label: string; state: MarkState }) {
  if (state === "CONFIRMED") {
    return (
      <span
        className="inline-flex items-center gap-1 border-2 border-ink bg-paper px-2 py-0.5 text-xs font-semibold text-ink"
        aria-label={`${label}: নিশ্চিত`}
      >
        <CheckIcon />
        <span>{label}</span>
      </span>
    );
  }

  if (state === "DISPUTED") {
    return (
      <span
        className="inline-flex items-center gap-1 border-2 border-accent-red bg-paper px-2 py-0.5 text-xs font-semibold text-accent-red"
        aria-label={`${label}: আপত্তি`}
      >
        <AlertIcon />
        <span>{label}</span>
      </span>
    );
  }

  if (state === "PENDING") {
    return (
      <span
        className="inline-flex items-center gap-1 border border-dashed border-ink-soft bg-paper px-2 py-0.5 text-xs font-medium text-ink-soft"
        aria-label={`${label}: বাকি`}
      >
        <span>{label}: বাকি</span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 border border-rule bg-paper px-2 py-0.5 text-xs text-ink-soft line-through"
      aria-label={`${label}: বাতিল`}
    >
      <span>{label}</span>
    </span>
  );
}

export function TwoMarks({
  employer,
  worker,
}: {
  employer: MarkState;
  worker: MarkState;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SingleStamp label="মালিক" state={employer} />
      <SingleStamp label="শ্রমিক" state={worker} />
    </div>
  );
}

/**
 * Small shape used inside 7-column month হাজিরা grid cells so both marks fit cleanly at 360px.
 */
export function CompactMarkDot({ state, who }: { state: MarkState; who: string }) {
  if (state === "CONFIRMED") {
    return (
      <svg
        aria-label={`${who}: নিশ্চিত`}
        viewBox="0 0 12 12"
        className="h-3 w-3 text-ink"
      >
        <rect x="1" y="1" width="10" height="10" fill="currentColor" />
      </svg>
    );
  }

  if (state === "DISPUTED") {
    return (
      <svg
        aria-label={`${who}: আপত্তি`}
        viewBox="0 0 12 12"
        className="h-3 w-3 text-accent-red"
      >
        <polygon points="6,1 11,11 1,11" fill="currentColor" />
      </svg>
    );
  }

  if (state === "PENDING") {
    return (
      <svg
        aria-label={`${who}: বাকি`}
        viewBox="0 0 12 12"
        className="h-3 w-3 text-ink-soft"
      >
        <rect
          x="1.5"
          y="1.5"
          width="9"
          height="9"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="2 2"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-label={`${who}: বাতিল`}
      viewBox="0 0 12 12"
      className="h-3 w-3 text-rule"
    >
      <line x1="2" y1="6" x2="10" y2="6" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
