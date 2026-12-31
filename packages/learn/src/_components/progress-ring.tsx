import { cn } from "@zoonk/ui/lib/utils";

const RADIUS = 42;
const STROKE = 9;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** How much of the ring a wait past its usual time draws while it turns. */
const MOVING_SHARE = 0.25;

export function ProgressRing({
  children,
  className,
  moving = false,
  share,
  strokeWidth = STROKE,
}: {
  children?: React.ReactNode;
  className?: string;
  /** Turns instead of filling, for a wait that ran past its usual time: a full ring means done. */
  moving?: boolean;
  /** Between 0 and 1. */
  share: number;
  /** In the ring's 100-unit box: one the size of a letter needs a heavier line. */
  strokeWidth?: number;
}) {
  const shown = moving ? MOVING_SHARE : Math.min(1, Math.max(0, share));
  const offset = (1 - shown) * CIRCUMFERENCE;

  return (
    <span
      aria-hidden="true"
      className={cn("relative inline-flex size-20 shrink-0 items-center justify-center", className)}
      data-slot="progress-ring"
    >
      <svg
        className={cn(
          "absolute inset-0 size-full -rotate-90",
          moving && "animation-duration-[2s] animate-spin motion-reduce:animate-none",
        )}
        data-moving={moving || undefined}
        viewBox="0 0 100 100"
      >
        <circle
          className="stroke-foreground/10"
          cx="50"
          cy="50"
          fill="none"
          r={RADIUS}
          strokeWidth={strokeWidth}
        />
        {shown > 0 && (
          <circle
            className="stroke-success"
            cx="50"
            cy="50"
            fill="none"
            r={RADIUS}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
            strokeLinecap="round"
            strokeWidth={strokeWidth}
          />
        )}
      </svg>
      {children}
    </span>
  );
}
