import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Opens, OpensBox } from "./opens";

/** Somebody's first month: down on a phone, across where there's room. A long one scrolls sideways. */
export function MonthRoad({
  className,
  isStill = false,
  ...props
}: React.ComponentProps<"ol"> & {
  /** Nothing on it opens, so a keyboard scrolls the road itself. */
  isStill?: boolean;
}) {
  return (
    <div className="@container/road">
      <div
        aria-label={isStill ? props["aria-label"] : undefined}
        className="focus-visible:inset-ring-ring/50 @3xl/road:scroll-fade-x rounded-lg outline-none focus-visible:inset-ring-[3px] @3xl/road:-mx-(--page-gutter,0px) @3xl/road:scrollbar-none @3xl/road:overflow-x-auto @3xl/road:overscroll-x-contain @3xl/road:px-(--page-gutter,0px)"
        role={isStill ? "group" : undefined}
        tabIndex={isStill ? 0 : undefined}
      >
        <ol
          className={cn(
            "flex flex-col @3xl/road:grid @3xl/road:auto-cols-[minmax(8rem,1fr)] @3xl/road:grid-flow-col @3xl/road:py-1.5",
            className,
          )}
          data-slot="month-road"
          {...props}
        />
      </div>
    </div>
  );
}

/** `folded` stands for several that are done. */
export type MonthStopState = "ahead" | "done" | "folded" | "next";

const DISC_CLASS = {
  ahead: "bg-muted",
  done: "bg-success/15",
  folded: "bg-success text-background forced-color-adjust-none",
  next: "ring-success ring-[3px]",
} as const satisfies Readonly<Record<MonthStopState, string>>;

const PICTURE_SIZE = 40;

function StopDisc({ children, state }: { children: React.ReactNode; state: MonthStopState }) {
  return (
    <span className="bg-background relative z-1 size-12 shrink-0 rounded-full @3xl/road:size-16">
      <span
        className={cn(
          "grid size-full place-items-center rounded-full",
          state !== "folded" && "text-muted-foreground",
          DISC_CLASS[state],
        )}
      >
        {children}
      </span>
      {state === "done" && (
        <span
          aria-hidden="true"
          className="bg-success text-background ring-background absolute -inset-e-1 -bottom-0.5 hidden size-5.5 place-items-center rounded-full ring-2 forced-color-adjust-none @3xl/road:grid"
        >
          <CheckIcon className="size-3.5" strokeWidth={3} />
        </span>
      )}
    </span>
  );
}

/** One stop of a `MonthRoad`: a course or a task by its picture, a person by their face. */
export function MonthStop({
  art,
  day,
  isLast = false,
  open,
  picture = null,
  state = "ahead",
  title,
}: {
  /** In the picture's place: a `PersonFace` with `size="72%"` of the stop. */
  art?: React.ReactNode;
  /** As short as it's said: "Mon", "Jan 5". */
  day?: string;
  /** The road ends here. */
  isLast?: boolean;
  open?: Opens;
  picture?: LessonIcon | null;
  state?: MonthStopState;
  title: React.ReactNode;
}) {
  const t = useExtracted();
  const isDone = state === "done";

  return (
    <li
      aria-current={state === "next" ? "step" : undefined}
      className="relative flex flex-col pb-5 last:pb-0 @3xl/road:pb-0"
      data-slot="month-stop"
      data-state={state}
    >
      {!isLast && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute inset-s-[23px] top-6 -bottom-6 w-0.5 forced-color-adjust-none @3xl/road:inset-s-1/2 @3xl/road:top-[30.5px] @3xl/road:bottom-auto @3xl/road:h-0.75 @3xl/road:w-full",
            isDone || state === "folded" ? "bg-success" : "bg-surface-3",
          )}
        />
      )}
      <OpensBox
        className="flex w-full items-center gap-4 rounded-lg text-start @3xl/road:flex-col @3xl/road:gap-2.5 @3xl/road:px-2 @3xl/road:text-center"
        open={open}
      >
        <StopDisc state={state}>
          {art ?? (
            <LessonPicture
              className="size-[62%]"
              drawn={state === "ahead"}
              picture={picture}
              size={PICTURE_SIZE}
            />
          )}
        </StopDisc>
        <span className="flex min-w-0 flex-1 items-center gap-3 @3xl/road:w-full @3xl/road:flex-col @3xl/road:gap-0.5">
          <span
            className={cn(
              "long-words min-w-0 flex-1 text-sm font-medium text-pretty wrap-anywhere @3xl/road:max-w-full @3xl/road:flex-none @3xl/road:text-balance",
              isDone && "text-muted-foreground",
            )}
          >
            {title}
          </span>
          {isDone && (
            <span className="sr-only">
              {t({
                description: "[completion-status] Somebody did this.",
                id: "studyItemDone",
                message: "Done",
              })}
            </span>
          )}
          {isDone && <DoneMark className="@3xl/road:hidden" />}
          {day && (
            <span
              className={cn(
                "text-muted-foreground shrink-0 font-mono text-xs tabular-nums",
                isDone && "hidden @3xl/road:block",
              )}
            >
              {day}
            </span>
          )}
        </span>
      </OpensBox>
    </li>
  );
}

/** Where the month ends. */
export function MonthFlag({
  isReached = false,
  ...stop
}: Pick<React.ComponentProps<typeof MonthStop>, "day" | "open" | "title"> & {
  isReached?: boolean;
}) {
  return (
    <MonthStop isLast picture={getSticker("flag")} state={isReached ? "done" : "ahead"} {...stop} />
  );
}
