import { cn } from "@zoonk/ui/lib/utils";
import { CHIP_CLASS } from "./chip";

/**
 * A centered screen shares the room above and below its group. Up next (`start`) stands a set
 * distance under the header instead, so its line and title hold their place while what's under
 * the title changes (a sentence, a wait, a cap).
 */
const STAGE_ALIGN = {
  center:
    "grid-rows-[1fr_auto_auto_auto_minmax(6.25rem,auto)_1fr] justify-items-center px-[min(6vw,1.5rem)] text-center lg:grid-rows-[1fr_auto_auto_auto_minmax(7.5rem,auto)_1fr] [@media(height<36em)]:grid-rows-[1fr_auto_auto_auto_auto_1fr]",
  start:
    "grid-rows-[clamp(2rem,14dvh,9rem)_auto_auto_auto_auto_1fr] px-4 text-left [@media(height<36em)]:grid-rows-[0.5rem_auto_auto_auto_auto_1fr]",
} as const;

/**
 * A story screen's layout, between a task frame's header and its bar: one object in the middle of
 * the room, a title, then at most one label or one row of readouts. Every screen of a story draws
 * the same rooms (the one under the title is kept even when empty), so stepping through it moves
 * nothing but what each screen is about. Nothing here animates in: the screen plays its one beat on
 * its object.
 */
export function Stage({
  align = "center",
  className,
  ...props
}: React.ComponentProps<"div"> & {
  /** `start` is Up next: the day's line of stops, then the next stop's words from the column's edge. */
  align?: "center" | "start";
}) {
  return (
    <div
      className={cn(
        "max-w-column @container/stage mx-auto grid min-h-0 w-full flex-1 grid-cols-[minmax(0,1fr)] overflow-y-auto pb-16 [@media(height<36em)]:pb-4",
        STAGE_ALIGN[align],
        className,
      )}
      data-align={align}
      data-slot="stage"
      {...props}
    />
  );
}

/**
 * The object's room: one height on every screen, its object standing on the room's floor, so the
 * title under it never moves between screens. On a short screen (a phone on its side, the largest
 * text) the room is as tall as its object, which the screen draws smaller there.
 */
export function StageObject({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "relative row-start-2 flex h-64 w-full items-end justify-center pb-2 in-data-[align=start]:h-40 in-data-[align=start]:items-center in-data-[align=start]:pb-0 lg:h-80 lg:in-data-[align=start]:h-48 @max-[18rem]/stage:h-auto @max-[18rem]/stage:pt-3 [@media(height<36em)]:h-auto [@media(height<36em)]:pt-2 [@media(height<36em)]:in-data-[align=start]:h-24",
        className,
      )}
      data-slot="stage-object"
      {...props}
    />
  );
}

/**
 * `as` is `h2` where the stage sits under a page's own title, such as a finished goal's Today: a
 * block's title there, a size under the page's.
 */
export function StageTitle({
  as: Heading = "h1",
  children,
  className,
  ...props
}: React.ComponentProps<"h1"> & { as?: "h1" | "h2" }) {
  return (
    <Heading
      className={cn(
        "row-start-4 mt-6 max-w-full wrap-anywhere outline-none lg:mt-10 [@media(height<36em)]:mt-3 [[data-slot=stage-kicker]~&]:mt-3",
        Heading === "h1"
          ? "text-title lg:text-5xl lg:leading-[1.1] lg:tracking-[-0.03em]"
          : "text-section text-balance",
        className,
      )}
      data-slot="stage-title"
      // A story moves focus here as each screen opens, so a screen reader says where it is.
      tabIndex={-1}
      {...props}
    >
      {children}
    </Heading>
  );
}

/**
 * The chip over a stage title, or the time at the end of the line on Up next.
 */
export function StageKicker({
  children,
  className,
  detail,
  ...props
}: React.ComponentProps<"p"> & { detail?: React.ReactNode }) {
  return (
    <p
      className={cn(
        "row-start-3 flex min-h-6 w-full items-center justify-between gap-3",
        className,
      )}
      data-slot="stage-kicker"
      {...props}
    >
      {children && <span className={CHIP_CLASS}>{children}</span>}
      {detail && (
        <span className="text-muted-foreground ms-auto font-mono text-xs tabular-nums">
          {detail}
        </span>
      )}
    </p>
  );
}

const LABEL_TONE = {
  brain: "text-brain-text font-semibold tabular-nums",
  muted: "text-muted-foreground",
  success: "text-success-text font-medium tabular-nums",
} as const;

/**
 * The one line under the title: what the object is (a mission's name, a course), or the one number
 * that goes with it in its color (`brain` for Brain Power, `success` for a gain). On Up next it's
 * the next stop's one sentence.
 */
export function StageLabel({
  className,
  tone = "muted",
  ...props
}: React.ComponentProps<"p"> & { tone?: keyof typeof LABEL_TONE }) {
  return (
    <p
      className={cn(
        "row-start-5 mt-3 flex items-center justify-center gap-1.5 self-start text-base in-data-[align=start]:block in-data-[align=start]:leading-6 lg:mt-4 lg:text-xl [&_svg]:size-4 [&_svg]:shrink-0 lg:[&_svg]:size-5",
        LABEL_TONE[tone],
        className,
      )}
      data-slot="stage-label"
      {...props}
    />
  );
}

/**
 * The one row of readouts under the title, three at most (`Readout` with `size="stage"`): with
 * three, each figure is a step smaller so the row holds on a phone.
 */
export function StageReadouts({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "row-start-5 mt-8 flex w-full flex-wrap items-start justify-center gap-x-10 gap-y-4 self-start max-lg:has-[>:nth-child(3)]:gap-x-6 max-lg:has-[>:nth-child(3)]:[--readout-size:2.25rem] lg:gap-x-14 lg:[--readout-size:3.5rem] @max-[18rem]/stage:gap-4 @max-[18rem]/stage:[--readout-size:2rem] [@media(height<36em)]:mt-4",
        className,
      )}
      data-slot="stage-readouts"
      {...props}
    />
  );
}
