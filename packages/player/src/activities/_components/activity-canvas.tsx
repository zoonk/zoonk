import { ANSWER_LINE } from "@zoonk/learn/_components/answer-tone";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { createContext, use } from "react";
import { ACTIVITY_COLOR } from "../_utils/activity-colors";

export const ACTIVITY_PANEL_CLASS =
  "bg-muted/50 rounded-[calc(var(--radius-xl)+var(--spacing)*4)] p-4";

/** A box inside an activity's panel. Every card, slot, cell and code block there is this box. */
export const ACTIVITY_BOX_CLASS = "bg-background rounded-xl border";

/** A box that holds a line or two of text. */
export const ACTIVITY_CARD_CLASS = cn(ACTIVITY_BOX_CLASS, "px-3 py-2.5");

/** A box pressed before the page hydrates (`data-held`) is drawn as the one the learner is working on. */
export const ACTIVITY_HELD_CLASS =
  "data-held:border-viz-accent data-held:ring-viz-accent data-held:ring-1 data-held:ring-inset";

/** Added to a box the learner taps or drags. */
export const ACTIVITY_CONTROL_CLASS =
  "focus-visible:ring-ring/50 min-h-11 text-left outline-none select-none focus-visible:ring-[3px]";

export const ACTIVITY_PRESS_CLASS = cn(ACTIVITY_CONTROL_CLASS, ACTIVITY_HELD_CLASS);

/** A box the learner types in. */
export const ACTIVITY_FIELD_CLASS = cn(
  ACTIVITY_BOX_CLASS,
  "focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-[3px]",
);

/** A place still to fill: the same 1px line, dashed. */
export const ACTIVITY_EMPTY_CLASS = "border-dashed bg-transparent";

/**
 * A box's 2px line: the one the learner is working in, and the right and wrong ones once checked,
 * with the dashed one for a right answer the learner didn't give. It is drawn inside the box, so
 * the box and everything around it stay where they were.
 */
export const ACTIVITY_LINE_CLASS = {
  active: ACTIVITY_COLOR.working.box,
  missed: ANSWER_LINE.missed,
  right: ACTIVITY_COLOR.right.box,
  wrong: ACTIVITY_COLOR.wrong.box,
};

export const ActivityNoteContext = createContext<React.ReactNode>(null);

export function ActivityCanvas({
  children,
  className,
  labelId,
  ...props
}: React.ComponentProps<"figure"> & { labelId: string }) {
  return (
    <figure
      aria-labelledby={labelId}
      className={cn(
        ACTIVITY_PANEL_CLASS,
        "flex flex-col gap-3 *:data-[slot=data-note]:order-last",
        className,
      )}
      data-slot="activity-canvas"
      {...props}
    >
      {use(ActivityNoteContext)}
      {children}
    </figure>
  );
}

export function ActivityTextAlternative({
  className,
  ...props
}: React.ComponentProps<"figcaption">) {
  return (
    <figcaption
      className={cn("sr-only", className)}
      data-slot="activity-text-alternative"
      {...props}
    />
  );
}

export function ActivityCanvasLabel({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("text-muted-foreground text-xs", className)}
      data-slot="activity-canvas-label"
      {...props}
    />
  );
}

export function ActivityReadout({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      className={cn("text-2xl font-medium tracking-tight tabular-nums", className)}
      data-slot="activity-readout"
      {...props}
    />
  );
}

export const SUM_PLUS = "+";
export const SUM_EQUALS = "=";
const UNKNOWN = "?";

/**
 * A total the question asks for: "?" until the check, then `total`, in the room the wider of
 * the two takes all along, so the number lands without moving the line it ends or the board under
 * it. The one not shown holds its room with its words drawn by CSS, so nothing reads them.
 */
export function AskedTotal({
  isHidden,
  total,
  totalClassName,
  unknownClassName,
}: {
  isHidden: boolean;
  total: string;
  totalClassName?: string;
  unknownClassName?: string;
}) {
  const sides = [
    { className: totalClassName, isShown: !isHidden, side: "total", text: total },
    { className: unknownClassName, isShown: isHidden, side: "unknown", text: UNKNOWN },
  ];

  return (
    <span className="inline-grid items-center justify-items-start *:col-start-1 *:row-start-1">
      {sides.map(({ className, isShown, side, text }) =>
        isShown ? (
          <span className={className} key={side}>
            {text}
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={cn(className, "invisible before:content-[attr(data-label)]")}
            data-label={text}
            key={side}
          />
        ),
      )}
    </span>
  );
}

export function ActivityCanvasSkeleton() {
  return (
    <Skeleton
      className="h-64 w-full rounded-[calc(var(--radius-xl)+var(--spacing)*4)]"
      data-slot="activity-canvas-skeleton"
    />
  );
}
