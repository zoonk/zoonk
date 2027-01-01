import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { cn } from "@zoonk/ui/lib/utils";
import { type Opens, OpensBox } from "./opens";

/**
 * Today and the next days that hold something, on a line. It scrolls sideways where they don't fit,
 * to the screen's own edges.
 */
export function DaysAhead({ className, ...props }: React.ComponentProps<"ol">) {
  return (
    <div className="-mx-(--page-gutter,0px) scrollbar-none overflow-x-auto overscroll-x-contain px-(--page-gutter,0px)">
      <ol
        className={cn("grid auto-cols-[minmax(8.5rem,1fr)] grid-flow-col", className)}
        data-slot="days-ahead"
        {...props}
      />
    </div>
  );
}

/** One day: what it's called, then what it holds, side by side, so a full day is a wide one and never a tower. */
export function DayAhead({
  children,
  day,
  holds = 1,
  isToday = false,
  more,
}: {
  children?: React.ReactNode;
  /** As short as it's said: "Today", "Wed", "Jan 7". */
  day: string;
  /** How many things `children` is. */
  holds?: number;
  isToday?: boolean;
  /** Beside its name: how many it holds beyond these. */
  more?: React.ReactNode;
}) {
  return (
    <li
      aria-current={isToday ? "date" : undefined}
      className="group/day relative flex min-w-0 flex-col gap-3 pt-9 pb-1"
      data-slot="day-ahead"
      style={{ gridColumn: `span ${holds}` }}
    >
      <span
        aria-hidden="true"
        className="bg-surface-3 absolute inset-x-0 top-[13px] h-0.5 forced-color-adjust-none"
      />
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-[7px] size-3.5 rounded-full forced-color-adjust-none",
          isToday
            ? "bg-success ring-success/20 inset-s-1 ring-4"
            : "bg-background ring-surface-3 inset-s-0 ring-2 ring-inset",
        )}
      />
      <span className="flex items-baseline gap-3 text-xs">
        <span
          className={cn(
            "font-mono tabular-nums",
            isToday ? "font-medium" : "text-muted-foreground",
          )}
        >
          {day}
        </span>
        {more}
      </span>
      <div
        className="grid flex-1 items-start *:pe-5"
        style={{ gridTemplateColumns: `repeat(${holds}, minmax(0, 1fr))` }}
      >
        {children}
      </div>
    </li>
  );
}

/** A large number and what it counts: "9 of 14 learned this week". */
export function DayCount({ children, count }: { children: React.ReactNode; count: string }) {
  return (
    <p className="flex flex-wrap items-end gap-x-2 gap-y-1">
      <span className="text-4xl leading-none font-semibold tracking-tight tabular-nums">
        {count}
      </span>
      <span className="text-muted-foreground max-w-24 min-w-16 flex-1 text-xs leading-4 text-balance">
        {children}
      </span>
    </p>
  );
}

const PICTURE_SIZE = 48;

/** Something a day holds: a course, or somebody who starts. */
export function DayThing({
  art,
  children,
  open,
  picture = null,
  title,
}: {
  /** In the picture's place, such as a `PersonFace`. */
  art?: React.ReactNode;
  /** One small thing under its name, such as a `PeopleMeter`. */
  children?: React.ReactNode;
  open?: Opens;
  picture?: LessonIcon | null;
  title: string;
}) {
  return (
    <OpensBox
      className="group/thing flex min-w-0 flex-col items-start gap-2 rounded-lg text-start"
      open={open}
    >
      {art ?? (
        <LessonPicture
          className="text-muted-foreground size-12"
          picture={picture}
          size={PICTURE_SIZE}
        />
      )}
      <span className="long-words text-sm font-medium text-pretty wrap-anywhere underline-offset-4 group-[a:hover]/thing:underline group-[button:hover]/thing:underline">
        {title}
      </span>
      {children}
    </OpensBox>
  );
}
