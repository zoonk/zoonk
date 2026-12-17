"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { Spinner } from "@zoonk/ui/components/spinner";
import { Trickster } from "@zoonk/ui/components/trickster";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { ListChecksIcon, Loader2Icon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useFormatDuration } from "../_utils/time-format";
import { useStopFocus } from "../_utils/use-stop-focus";
import { LearnLink } from "../learn-link";
import { getStopKind } from "../session/set-stops";
import { CHIP_CLASS } from "./chip";
import { KindMark } from "./kind-tile";
import { DoneMark, SkippedMark, StatusMark } from "./status-mark";
import { StepOpenFailed } from "./step-open-failed";
import { isLongStop, useQuestionCount, useStopLine, useStopTitle } from "./stop-copy";
import { TITLE_ROW_CLASS } from "./title-row";

/** 44px inside the hairline under it, where the row's press area ends. */
const ROW_CLASS = cn(
  "group/stop relative isolate flex items-center gap-3 border-b py-3 last:border-b-0",
  "before:-inset-x-bleed before:pointer-events-none before:absolute before:inset-y-0.5 before:-z-10 before:rounded-lg before:transition-colors",
);

const PRESSABLE_ROW_CLASS =
  "[@media(hover:hover)]:has-[[data-slot=stop-open]:hover]:before:bg-muted/70";

const TILE_CLASS = cn(
  "group/stop relative isolate flex flex-col gap-2 border-b py-3.5 last:border-b-0",
  "before:-inset-x-bleed before:bg-surface-3 before:pointer-events-none before:absolute before:inset-y-0.5 before:-z-10 before:rounded-xl",
);

/** Its `::after` covers the whole row, so the row is one target with its focus ring there. */
const OPEN_CLASS =
  "after:-inset-x-bleed focus-visible:after:ring-ring/50 flex min-w-0 text-left outline-none after:absolute after:inset-y-0 after:rounded-lg focus-visible:after:ring-[3px] focus-visible:after:ring-inset aria-disabled:cursor-default group-data-[current=tile]/stop:after:rounded-xl";

const VALUE_CLASS = "text-muted-foreground flex items-center font-mono text-xs tabular-nums";

/** A value with no minutes takes room only for the spinner a press shows. */
const BUSY_ONLY_CLASS = "hidden group-has-[[data-slot=stop-open][aria-busy=true]]/stop:flex";

/** What a press on the row does: a page to open, or a start that resolves to false only for a failure to show. */
export type StopOpen =
  | { href: string; lessonWritten?: boolean; prefetch?: false }
  | { start: () => Promise<boolean> };

export function StopRows({ className, ...props }: React.ComponentProps<"ol">) {
  return <ol className={cn("flex flex-col", className)} data-slot="stop-rows" {...props} />;
}

function isOver({ status }: Pick<GoalStop, "status">): boolean {
  return status === "done" || status === "known" || status === "skipped";
}

/** The stop's mark: a check once it's done, its kind until then, the wait while it's written. */
function StopMark({ className, stop }: { className?: string; stop: GoalStop }) {
  const t = useExtracted();

  if (stop.status === "done" || stop.status === "known") {
    return <DoneMark className={cn("size-3.5", className)} />;
  }

  if (stop.status === "skipped") {
    return <SkippedMark className={className} />;
  }

  if (stop.wait === "writing") {
    return (
      <Spinner
        aria-label={t("Getting ready…")}
        className={cn("text-muted-foreground size-3.5", className)}
      />
    );
  }

  return stop.kind === "trickster" ? (
    <Trickster className={cn("size-4", className)} view="face" />
  ) : (
    <KindMark className={className} kind={getStopKind(stop)} />
  );
}

function useStatusText() {
  const t = useExtracted();

  return ({ locked, stop }: { locked: boolean; stop: GoalStop }): string => {
    switch (stop.status) {
      case "done":
        return t(", done");
      case "known":
        return t({
          description:
            "Read aloud after a lesson's title in today's list: a test showed the learner already knows it.",
          message: ", already known",
        });
      case "skipped":
        return t(", skipped");
      case "active":
      case "later":
      case "todo":
        return locked ? t(", locked until more free lessons come back") : "";
      default:
        return stop.status satisfies never;
    }
  };
}

type OpenButtonProps = {
  children: React.ReactNode;
  ref: React.Ref<HTMLButtonElement>;
  start: () => Promise<boolean>;
};

function OpenButton({ children, ref, start }: OpenButtonProps) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const open = () => {
    setFailed(false);

    startTransition(async () => {
      const { data: opened } = await safeAsync(start);
      setFailed(!opened);
    });
  };

  return (
    <span className="flex min-w-0 flex-col">
      <button
        aria-busy={pending || undefined}
        aria-disabled={pending || undefined}
        className={OPEN_CLASS}
        data-slot="stop-open"
        onClick={pending ? undefined : open}
        ref={ref}
        type="button"
      >
        {children}
      </button>
      {failed && <StepOpenFailed />}
    </span>
  );
}

function Open({ children, open }: { children: React.ReactNode; open: StopOpen }) {
  const focus = useStopFocus();

  return "href" in open ? (
    <LearnLink
      className={OPEN_CLASS}
      data-slot="stop-open"
      href={open.href}
      lessonWritten={open.lessonWritten}
      prefetch={open.prefetch}
      ref={focus}
    >
      {children}
    </LearnLink>
  ) : (
    <OpenButton ref={focus} start={open.start}>
      {children}
    </OpenButton>
  );
}

/** A long task's minutes, which a press on the row turns into its spinner; a lock where it can't start. */
function StopValue({ locked, stop }: { locked: boolean; stop: GoalStop }) {
  const formatDuration = useFormatDuration();
  const valueClass = cn(VALUE_CLASS, "h-5");

  if (isOver(stop)) {
    return null;
  }

  if (locked) {
    return (
      <span className={valueClass}>
        <LockIcon aria-hidden="true" className="size-4" data-slot="stop-lock" />
      </span>
    );
  }

  return (
    <span className={cn(valueClass, "relative", !stop.minutes && `w-3.5 ${BUSY_ONLY_CLASS}`)}>
      {stop.minutes && (
        <span className="group-has-[[data-slot=stop-open][aria-busy=true]]/stop:invisible">
          {formatDuration(stop.minutes)}
        </span>
      )}
      <Loader2Icon
        aria-hidden="true"
        className="absolute inset-y-0 right-0 my-auto hidden size-3.5 animate-spin group-has-[[data-slot=stop-open][aria-busy=true]]/stop:block"
      />
    </span>
  );
}

type StopDisplay = { isTile: boolean; locked: boolean; mission: boolean; stop: GoalStop };

function StopName({ isTile, locked, mission, stop }: StopDisplay) {
  const t = useExtracted();
  const title = useStopTitle();
  const statusText = useStatusText();

  return (
    <span
      className={cn(
        "text-sm leading-5 text-balance",
        isTile ? "font-semibold" : "font-medium",
        (isOver(stop) || locked) && "text-muted-foreground",
      )}
    >
      {title(stop)}
      <span className="sr-only">{statusText({ locked, stop })}</span>
      {mission && <span className="sr-only">{t(", counts toward a mission")}</span>}
    </span>
  );
}

function LongStopChips({ stop }: { stop: GoalStop }) {
  const t = useExtracted();
  const questionCount = useQuestionCount();

  return (
    <span className="flex flex-wrap gap-1.5 ps-7">
      {stop.questions && (
        <span className={CHIP_CLASS}>{questionCount(stop.questions, stop.kind)}</span>
      )}
      {stop.summary && !stop.questions && (
        <span
          className={cn(CHIP_CLASS, "h-auto min-h-5.5 max-w-full py-1 leading-snug wrap-anywhere")}
        >
          {stop.summary}
        </span>
      )}
      {stop.fullPaper && (
        <span className={CHIP_CLASS}>
          {t({
            description:
              "A chip on a mock exam: it has the real exam's questions, length and clock.",
            message: "The real paper",
          })}
        </span>
      )}
    </span>
  );
}

function TileDetail({ stop }: { stop: GoalStop }) {
  const stopLine = useStopLine();

  if (isLongStop(stop)) {
    return stop.questions || stop.summary || stop.fullPaper ? <LongStopChips stop={stop} /> : null;
  }

  const line = stopLine(stop);
  return line && <p className="text-muted-foreground ps-7 text-xs text-pretty">{line}</p>;
}

type StopLineProps = {
  /** A lesson past the free ones. */
  locked?: boolean;
  mission?: boolean;
  /** Left out, the row can't be pressed. */
  open?: StopOpen;
  stop: GoalStop;
};

/** On the tile, whose title can wrap over its line, everything sits on the title's first line. */
function StopLine({
  isTile,
  locked = false,
  mission: countsTowardMission = false,
  open,
  stop,
}: StopLineProps & { isTile: boolean }) {
  const mission = countsTowardMission && !isOver(stop);
  const name = <StopName isTile={isTile} locked={locked} mission={mission} stop={stop} />;

  return (
    <>
      <span className="flex h-5 w-4 shrink-0 items-center justify-center">
        <StopMark stop={stop} />
      </span>
      <span className={cn(TITLE_ROW_CLASS, "flex-1", isTile && "items-start")}>
        {open ? <Open open={open}>{name}</Open> : name}
        <span className={mission ? "flex h-5 items-center gap-1.5" : "contents"}>
          {mission && <ListChecksIcon aria-hidden="true" className="text-brain size-3.5" />}
          <StopValue locked={locked} stop={stop} />
        </span>
      </span>
    </>
  );
}

/**
 * One stop of a set: its kind's mark, its title and a long task's minutes; once it's over, its mark and a
 * muted title. `current` is the stop that comes next: the large tile a screen leads with, or the
 * highlighted row of a list beside the stop itself.
 */
export function StopRow({ current, ...line }: StopLineProps & { current?: "row" | "tile" }) {
  const { open, stop } = line;

  if (current === "tile") {
    return (
      <li
        aria-current="step"
        className={TILE_CLASS}
        data-current={current}
        data-slot="stop-row"
        data-status={stop.status}
      >
        <div className="flex items-start gap-3">
          <StopLine isTile {...line} />
        </div>
        <TileDetail stop={stop} />
      </li>
    );
  }

  return (
    <li
      aria-current={current ? "step" : undefined}
      className={cn(ROW_CLASS, open && PRESSABLE_ROW_CLASS, current && "before:bg-muted")}
      data-current={current}
      data-slot="stop-row"
      data-status={stop.status}
    >
      <StopLine isTile={false} {...line} />
    </li>
  );
}

/** What the set after this one teaches, as the list's last row. */
export function FollowingSetRow({ following }: { following: { lessons: number; title: string } }) {
  const t = useExtracted();

  return (
    <li className={ROW_CLASS} data-slot="following-set">
      <StatusMark status="todo" />
      <span className={cn(TITLE_ROW_CLASS, "flex-1")}>
        <span className="text-muted-foreground text-sm leading-5 font-medium text-balance">
          {t({
            description:
              "The last row of the learner's list of lessons: what they study after these. {title} names a chapter or a topic.",
            message: "Then: {title}",
            values: { title: following.title },
          })}
        </span>
        <span className={VALUE_CLASS}>
          {t("{count, plural, one {# lesson} other {# lessons}}", { count: following.lessons })}
        </span>
      </span>
    </li>
  );
}
