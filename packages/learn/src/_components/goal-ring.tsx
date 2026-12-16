import { cn } from "@zoonk/ui/lib/utils";

/** `reminder` is a day ahead that holds a bell. */
export type GoalRingTrack = "default" | "reminder" | "today" | "week";

const TRACK_CLASS: Readonly<Record<GoalRingTrack, string>> = {
  default: "stroke-foreground/10",
  reminder: "stroke-success/50 contrast-more:stroke-success/80",
  today: "stroke-foreground/35 contrast-more:stroke-foreground/65",
  week: "stroke-foreground/20 contrast-more:stroke-foreground/50",
};

/** One size on every week row, from Today's narrow side panel to the summary. */
const GOAL_RING_SIZE_CLASS = "aspect-square w-7.5 max-w-full [&>svg:not(:first-child)]:max-w-1/2";

const BOX = 36;
const CENTER = BOX / 2;

/** A heavier line at `key` size, where the ring is a mark in a row. */
const SIZE = {
  day: { box: GOAL_RING_SIZE_CLASS, stroke: 3 },
  key: { box: "size-3.5 [&>svg:not(:first-child)]:size-5/7", stroke: 5.5 },
} as const;

export function GoalRing({
  children,
  className,
  quiet = false,
  share,
  size = "day",
  track = "default",
}: {
  children?: React.ReactNode;
  className?: string;
  /** Beside a stronger ring, as a chart's bars beside its best. */
  quiet?: boolean;
  /** Between 0 and 1. */
  share: number;
  size?: keyof typeof SIZE;
  track?: GoalRingTrack;
}) {
  const { box, stroke } = SIZE[size];
  // The stroke's outer edge on the box's, so the ring's ink lines up where its box does.
  const radius = CENTER - stroke / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex items-center justify-center [&>svg:not(:first-child)]:size-3.5",
        box,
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
          r={radius}
          strokeWidth={stroke}
        />
        {share > 0 && (
          <circle
            className={quiet ? "stroke-success/45" : "stroke-success"}
            cx={CENTER}
            cy={CENTER}
            fill="none"
            r={radius}
            strokeDasharray={circumference}
            strokeDashoffset={(1 - Math.min(1, share)) * circumference}
            strokeLinecap="round"
            strokeWidth={stroke}
          />
        )}
      </svg>
      {children}
    </span>
  );
}
