import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";

const RADIUS = 42;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function getOffset(share: number): number {
  return (1 - Math.min(1, Math.max(0, share))) * CIRCUMFERENCE;
}

function fillFrom(share: number | undefined): CSSPropertiesWithVariables | undefined {
  return share === undefined ? undefined : { "--ring-from": getOffset(share) };
}

const TONE_CLASS = { energy: "stroke-energy", success: "stroke-success" } as const;

/**
 * A share as a ring, with what it counts inside. `tone="energy"` is Energy's amber; `fillsFrom` is
 * the share it had before, for the one beat that fills it to where it is now.
 */
export function ProgressRing({
  children,
  className,
  fillsFrom,
  share,
  tone = "success",
}: {
  children?: React.ReactNode;
  className?: string;
  /** Between 0 and 1. */
  fillsFrom?: number;
  /** Between 0 and 1. */
  share: number;
  tone?: keyof typeof TONE_CLASS;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("relative inline-flex size-20 shrink-0 items-center justify-center", className)}
      data-slot="progress-ring"
    >
      <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 100 100">
        <circle
          className="stroke-foreground/10"
          cx="50"
          cy="50"
          fill="none"
          r={RADIUS}
          strokeWidth="9"
        />
        <circle
          className={cn(TONE_CLASS[tone], fillsFrom !== undefined && "animate-ring")}
          cx="50"
          cy="50"
          fill="none"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={getOffset(share)}
          strokeLinecap="round"
          strokeWidth="9"
          style={fillFrom(fillsFrom)}
        />
      </svg>
      {children}
    </span>
  );
}
