import { cn } from "@zoonk/ui/lib/utils";

/**
 * A story screen's layout, between a task frame's header and its bar: one object in the middle of
 * the room, a title, then at most one label or one row of readouts. Every screen of a story draws
 * the same rooms (the one under the title is kept even when empty), so stepping through it moves
 * nothing but what each screen is about. Nothing here animates in: the screen plays its one beat on
 * its object.
 */
export function Stage({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "max-w-column mx-auto grid min-h-0 w-full flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[1fr_auto_auto_6.25rem_1fr] justify-items-center overflow-y-auto px-6 pb-16 text-center lg:grid-rows-[1fr_auto_auto_7.5rem_1fr] [@media(height<36em)]:grid-rows-[1fr_auto_auto_auto_1fr] [@media(height<36em)]:pb-4",
        className,
      )}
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
        "relative row-start-2 flex h-64 w-full items-end justify-center pb-2 lg:h-80 [@media(height<36em)]:h-auto [@media(height<36em)]:pt-2",
        className,
      )}
      data-slot="stage-object"
      {...props}
    />
  );
}

export function StageTitle({ children, className, ...props }: React.ComponentProps<"h1">) {
  return (
    <h1
      className={cn(
        "text-title row-start-3 mt-6 lg:mt-10 lg:text-5xl lg:leading-[1.1] lg:tracking-[-0.03em] [@media(height<36em)]:mt-3",
        className,
      )}
      data-slot="stage-title"
      {...props}
    >
      {children}
    </h1>
  );
}

const LABEL_TONE = {
  brain: "text-brain-text font-semibold tabular-nums",
  muted: "text-muted-foreground",
  success: "text-success-text font-medium tabular-nums",
} as const;

/**
 * The one line under the title: what the object is (a mission's name, a course), or the one number
 * that goes with it in its color (`brain` for Brain Power, `success` for a gain).
 */
export function StageLabel({
  className,
  tone = "muted",
  ...props
}: React.ComponentProps<"p"> & { tone?: keyof typeof LABEL_TONE }) {
  return (
    <p
      className={cn(
        "row-start-4 mt-3 flex items-center justify-center gap-1.5 self-start text-base lg:mt-4 lg:text-xl [&_svg]:size-4 [&_svg]:shrink-0 lg:[&_svg]:size-5",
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
        "row-start-4 mt-8 flex w-full flex-wrap items-start justify-center gap-x-10 gap-y-4 self-start max-lg:has-[>:nth-child(3)]:gap-x-6 max-lg:has-[>:nth-child(3)]:[--readout-size:2.25rem] lg:gap-x-14 lg:[--readout-size:3.5rem] [@media(height<36em)]:mt-4",
        className,
      )}
      data-slot="stage-readouts"
      {...props}
    />
  );
}
