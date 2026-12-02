"use client";

import { Badge } from "@zoonk/ui/components/badge";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { Loader2Icon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindMark } from "../_components/kind-tile";
import { TITLE_ROW_CLASS } from "../_components/title-row";
import { useFormatDuration } from "../_utils/time-format";
import { isAlreadyFixed } from "../session/block-kind";
import { BlockMark } from "../session/block-mark";
import { type DayStep } from "../session/session-types";
import { useBlockTitle } from "../session/use-block-copy";
import { type BackAgain, BackAgainMark, useBackAgain } from "./today-back-again";
import { TodayBlockOptions } from "./today-block-options";
import { useTodayScreen } from "./today-context";
import { NEXT_TITLE_ID } from "./today-ids";
import { NextLine } from "./today-next-line";
import { getLessonAgainId, isFinished } from "./today-queue";
import { LessonAgainLink, ROW_OPEN_CLASS, RowOpen } from "./today-row-open";
import { useStepGettingReady } from "./use-today-copy";

const ROW_HIGHLIGHT_CLASS =
  "before:pointer-events-none before:absolute before:-inset-x-2.5 before:inset-y-0.5 before:-z-10 before:rounded-lg before:transition-colors";

export function getRowClass({ isNext }: { isNext: boolean }): string {
  return cn(
    "group/row relative isolate flex min-h-11 items-center gap-3 border-b py-2.75 last:border-b-0 has-[+[aria-current=step]]:border-b-0",
    ROW_HIGHLIGHT_CLASS,
    isNext
      ? "before:bg-muted border-b-0"
      : "[@media(hover:hover)]:has-[[data-slot=today-row-open]:hover]:before:bg-muted/70",
  );
}

/** The next block grows: its title a size up, its subject and its test on a line of their own. */
const NEXT_ROW_CLASS = cn(
  "group/row before:bg-muted relative isolate flex flex-col gap-2.5 py-3.5 [&+li]:border-t-0",
  "before:pointer-events-none before:absolute before:-inset-x-2.5 before:inset-y-0 before:-z-10 before:rounded-xl",
);

export const ROW_MARK_CLASS = "flex h-5 w-4 shrink-0 items-center justify-center";

/** The row's own open replaces its time with a spinner, leaving the test offer independent. */
function RowTime({ minutes }: { minutes: number }) {
  const formatDuration = useFormatDuration();

  return (
    <span className="relative text-end">
      <span className="group-has-[[data-slot=today-row-open][aria-busy=true]]/row:invisible">
        {formatDuration(minutes)}
      </span>
      <Loader2Icon
        aria-hidden="true"
        className="absolute inset-y-0 right-0 my-auto hidden size-3.5 animate-spin group-has-[[data-slot=today-row-open][aria-busy=true]]/row:block"
      />
    </span>
  );
}

function useRowStatus(block: DayStep, capped: boolean): string {
  const t = useExtracted();

  if (block.status === "completed") {
    return t(", done");
  }

  if (block.status === "skipped") {
    return t(", skipped");
  }

  return capped ? t(", locked until more free lessons come back") : "";
}

/** Whether the row can't start today: a lesson past the free ones, or writing whose grade comes back first. */
function useIsLocked() {
  const { capped } = useTodayScreen();

  return (block: DayStep): boolean =>
    capped.has(block.position) || block.writingAvailability?.status === "tomorrow";
}

function RowName({
  block,
  isNext,
  reason,
  status,
  title,
}: {
  block: DayStep;
  isNext: boolean;
  reason: BackAgain | null;
  status: string;
  title: string;
}) {
  const locked = useIsLocked()(block);

  return (
    <span
      className={cn(
        "text-balance",
        isNext ? "text-lg leading-6 font-semibold tracking-tight" : "text-sm leading-5 font-medium",
        (isFinished(block) || locked) && "text-muted-foreground",
      )}
      id={isNext ? NEXT_TITLE_ID : undefined}
    >
      {title}
      {reason && <BackAgainMark isNext={isNext} reason={reason} />}
      {status && <span className="sr-only">{status}</span>}
    </span>
  );
}

function RowTarget({
  block,
  isNext,
  lessonAgainId,
  opens,
}: {
  block: DayStep;
  isNext: boolean;
  lessonAgainId: string | null;
  opens: boolean;
}) {
  const title = useBlockTitle()(block);
  const { capped } = useTodayScreen();
  const status = useRowStatus(block, capped.has(block.position));
  const reason = useBackAgain(block);
  const label = `${title}${status}`;
  const describedBy = reason?.id;

  const name = (
    <RowName block={block} isNext={isNext} reason={reason} status={status} title={title} />
  );

  if (lessonAgainId) {
    return (
      <LessonAgainLink describedBy={describedBy} label={label} lessonId={lessonAgainId}>
        {name}
      </LessonAgainLink>
    );
  }

  const readsAgain = block.status === "completed" && Boolean(block.maps);

  if (
    (isFinished(block) && !readsAgain) ||
    block.waitReason ||
    block.preparing ||
    capped.has(block.position) ||
    !opens
  ) {
    return name;
  }

  return (
    <RowOpen block={block} describedBy={describedBy} isNext={isNext} label={label}>
      {name}
    </RowOpen>
  );
}

/** Work past the day's list: it never counts toward the day's progress. */
function ExtraTag() {
  const t = useExtracted();

  return (
    <Badge className="font-sans" variant="outline">
      {t({
        description:
          "Tags a row of today's study list the learner added after the day's list, which doesn't count toward the day's progress.",
        message: "Extra",
      })}
    </Badge>
  );
}

/** A block still being written wears the wait as its mark, with nothing under its title. */
function RowMark({ block, isNext }: { block: DayStep; isNext: boolean }) {
  const isGettingReady = useStepGettingReady();

  return (
    <span className={cn(ROW_MARK_CLASS, isNext && "h-6")}>
      {isGettingReady(block) && !isFinished(block) ? (
        <Spinner className="text-muted-foreground size-3.5" data-slot="today-row-writing" />
      ) : (
        <BlockMark block={block} />
      )}
    </span>
  );
}

/** The minutes a block takes, a lock where it can't start today, nothing once it's done. */
function RowEnd({ block, isNext }: { block: DayStep; isNext: boolean }) {
  const locked = useIsLocked()(block);
  const finished = isFinished(block);

  if (!block.extra && finished) {
    return null;
  }

  return (
    <span
      className={cn(
        "text-muted-foreground flex shrink-0 items-center gap-1.5 font-mono text-xs tabular-nums",
        isNext ? "h-6" : "h-5",
      )}
    >
      {block.extra && <ExtraTag />}
      {locked && <LockIcon aria-hidden="true" className="size-4" data-slot="today-row-lock" />}
      {!locked && !finished && !isAlreadyFixed(block) && (
        <RowTime minutes={block.estimatedMinutes} />
      )}
    </span>
  );
}

function RowOptions({
  block,
  isNext,
  onSkipChange,
}: Pick<BlockRowProps, "block" | "isNext" | "onSkipChange">) {
  return (
    <div
      className={cn(
        "relative z-1 flex w-11 shrink-0 items-center justify-end pointer-fine:w-9",
        isNext ? "-my-2.5" : "-my-2.75",
      )}
      data-slot="today-row-options"
    >
      <TodayBlockOptions block={block} onSkipChange={onSkipChange} />
    </div>
  );
}

type BlockRowProps = {
  block: DayStep;
  isNext: boolean;
  /** Called as the learner skips the row or puts it back, before the day reads again. */
  onSkipChange?: (block: DayStep) => void;
  opens?: boolean;
  showSubject: boolean;
};

/**
 * One line per block: its kind's mark, its title, its minutes and "…". The next block grows. A
 * finished row shows no minutes: they were the plan's estimate, not time studied.
 */
export function BlockRow({
  block,
  isNext,
  onSkipChange,
  opens = true,
  showSubject,
}: BlockRowProps) {
  const lessonAgainId = getLessonAgainId(block);

  const line = (
    <>
      <RowMark block={block} isNext={isNext} />
      <div className={cn(TITLE_ROW_CLASS, "min-w-0 flex-1")}>
        <RowTarget block={block} isNext={isNext} lessonAgainId={lessonAgainId} opens={opens} />
        <RowEnd block={block} isNext={isNext} />
      </div>
      <RowOptions block={block} isNext={isNext} onSkipChange={onSkipChange} />
    </>
  );

  if (isNext) {
    return (
      <li
        aria-current="step"
        className={NEXT_ROW_CLASS}
        data-position={block.position}
        data-slot="today-next"
      >
        <div className="flex items-center gap-3">{line}</div>
        <NextLine block={block} showSubject={showSubject} />
      </li>
    );
  }

  return (
    <li
      className={cn(
        getRowClass({ isNext: false }),
        lessonAgainId && "[@media(hover:hover)]:has-[a:hover]:before:bg-muted/70",
      )}
      data-position={block.position}
    >
      {line}
    </li>
  );
}

export function PlanLessonRow({
  busy,
  current,
  disabled = busy,
  minutes,
  onOpen,
  title,
}: {
  busy: boolean;
  current: boolean;
  disabled?: boolean;
  minutes: number;
  onOpen: (() => void) | null;
  title: string;
}) {
  const name = (
    <span className="min-w-0 flex-1 text-sm leading-5 font-medium text-balance">{title}</span>
  );

  return (
    <li
      aria-current={current ? "step" : undefined}
      className={cn(getRowClass({ isNext: current }), onOpen && disabled && !busy && "opacity-50")}
    >
      <span className={ROW_MARK_CLASS}>
        <KindMark kind="lesson" />
      </span>

      <div className={cn(TITLE_ROW_CLASS, "min-w-0 flex-1")}>
        {onOpen ? (
          <button
            aria-busy={busy || undefined}
            aria-disabled={disabled || undefined}
            className={cn(ROW_OPEN_CLASS, "after:inset-x-0")}
            data-slot="today-row-open"
            onClick={disabled ? undefined : onOpen}
            type="button"
          >
            {name}
          </button>
        ) : (
          name
        )}

        <span className="text-muted-foreground flex h-5 items-center font-mono text-xs tabular-nums">
          <RowTime minutes={minutes} />
        </span>
      </div>
    </li>
  );
}
