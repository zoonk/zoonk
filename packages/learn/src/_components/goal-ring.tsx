import { cn } from "@zoonk/ui/lib/utils";

/** `reminder` is a day ahead that holds a bell. */
export type GoalRingTrack = "default" | "reminder" | "today" | "week";

const TRACK_CLASS: Readonly<Record<GoalRingTrack, string>> = {
  default: "stroke-foreground/10",
  reminder: "stroke-success/50 contrast-more:stroke-success/80",
  today: "stroke-foreground/35 contrast-more:stroke-foreground/65",
  week: "stroke-foreground/20 contrast-more:stroke-foreground/50",
};

/** One size on every week row, from Learn's narrow side panel to the summary. */
const SIZE_CLASS = "aspect-square w-7.5 max-w-full [&>svg:not(:first-child)]:max-w-1/2";

const BOX = 36;
const CENTER = BOX / 2;
const STROKE = 3;
// The stroke's outer edge on the box's, so the ring's ink lines up where its box does.
const RADIUS = CENTER - STROKE / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function GoalRing({
  children,
  className,
  quiet = false,
  share,
  track = "default",
}: {
  children?: React.ReactNode;
  className?: string;
  /** Beside a stronger ring, as a chart's bars beside its best. */
  quiet?: boolean;
  /** Between 0 and 1. */
  share: number;
  track?: GoalRingTrack;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex items-center justify-center [&>svg:not(:first-child)]:size-3.5",
        SIZE_CLASS,
        className,
      )}
      data-slot="goal-ring"
    >
      <svg className="absolute inset-0 size-full -rotate-90" viewBox={`0 0 ${BOX} ${BOX}`}>
        <circle
          className={TRACK_CLASS[track]}
          cx={CENTER}
          cy={CENTER}
          fill="none"
          r={RADIUS}
          strokeWidth={STROKE}
        />
        {share > 0 && (
          <circle
            className={quiet ? "stroke-success/45" : "stroke-success"}
            cx={CENTER}
            cy={CENTER}
            fill="none"
            r={RADIUS}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={(1 - Math.min(1, share)) * CIRCUMFERENCE}
            strokeLinecap="round"
            strokeWidth={STROKE}
          />
        )}
      </svg>
      {children}
    </span>
  );
}
