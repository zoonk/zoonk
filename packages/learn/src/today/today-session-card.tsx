"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type DayStep } from "../session/session-types";
import { BlockRow } from "./today-block-row";
import { ComingLessonsRow } from "./today-coming-lessons";
import { useTodayScreen } from "./today-context";
import { DayProgress } from "./today-day-progress";
import { TodayDayStatus } from "./today-day-status";
import { FoldRow, focusRevealedRow, useMoreLabel } from "./today-fold-row";
import { SESSION_LIST_ID } from "./today-ids";
import { getFoldedRows, splitTodayQueue } from "./today-queue";
import { TodayUpNext } from "./today-up-next";

const DONE_ROWS = 1;

/** Skipped blocks fold in with the done ones, so the row says which is which. */
function useDoneFoldLabel(done: readonly DayStep[]): string {
  const t = useExtracted();
  const skipped = done.filter((block) => block.status === "skipped").length;
  const completed = done.length - skipped;

  const doneLabel = t({
    description:
      "[session-step-count] Number of steps the learner has completed in today’s session.",
    message: "{count, plural, one {# done} other {# done}}",
    values: { count: completed },
  });

  if (skipped === 0) {
    return doneLabel;
  }

  const skippedLabel = t({
    description: "Folded skipped blocks",
    message: "{count, plural, one {# skipped} other {# skipped}}",
    values: { count: skipped },
  });

  return completed === 0 ? skippedLabel : [doneLabel, skippedLabel].join(FACT_SEPARATOR);
}

/**
 * A skip moves its row into the folded done rows and a put-back moves it out, taking the focused
 * "…" with it: once the day reads again, focus goes to the fold row or to the restored row's "…".
 */
function useFocusAfterSkip({
  blocks,
  fold,
  list,
}: {
  blocks: readonly DayStep[];
  fold: React.RefObject<HTMLButtonElement | null>;
  list: React.RefObject<HTMLOListElement | null>;
}) {
  const pending = useRef<{ position: number; skipped: boolean } | null>(null);

  useEffect(() => {
    const want = pending.current;
    const block = want && blocks.find((step) => step.position === want.position);

    if (!want || !block || (block.status === "skipped") !== want.skipped) {
      return;
    }

    pending.current = null;

    const target = want.skipped
      ? fold.current
      : list.current?.querySelector<HTMLElement>(
          `[data-position="${want.position}"] [data-slot=today-row-options] button`,
        );

    target?.focus();
  }, [blocks, fold, list]);

  return (block: DayStep) => {
    pending.current = { position: block.position, skipped: block.skip === "offer" };
  };
}

function SessionQueue({ next }: { next: DayStep | null }) {
  const t = useExtracted();
  const { today } = useTodayScreen();
  const { blocks, lessonsComing, lessonsToPrepare } = today.session;
  const [doneOpen, setDoneOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const doneFoldRef = useRef<HTMLButtonElement>(null);
  const revealFrom = useRef<number | null>(null);
  const onSkipChange = useFocusAfterSkip({ blocks, fold: doneFoldRef, list: listRef });
  const opens = next !== null;
  const subjects = new Set(blocks.map((block) => block.subject ?? block.subjectExtra));
  const showSubject = [...subjects].filter(Boolean).length > 1;
  const { after, before, done } = splitTodayQueue({ blocks, nextPosition: next?.position ?? null });
  const foldsDone = done.length > DONE_ROWS || done.some((block) => block.skip === "putBack");
  const doneLabel = useDoneFoldLabel(done);

  // Activity keeps state while Today hides, so every visit starts folded.
  useLayoutEffect(
    () => () => {
      setDoneOpen(false);
      setMoreOpen(false);
    },
    [],
  );

  useEffect(() => {
    const from = revealFrom.current;
    revealFrom.current = null;

    if (moreOpen && from !== null) {
      focusRevealedRow(listRef.current?.children.item(from));
    }
  }, [moreOpen]);

  const lessonsAhead = lessonsComing || lessonsToPrepare;
  const folded = getFoldedRows({ after, lessonsAhead });
  const moreLabel = useMoreLabel(folded);

  const toggleMore = () => {
    revealFrom.current = moreOpen ? null : (listRef.current?.children.length ?? null);
    setMoreOpen(!moreOpen);
  };

  if (blocks.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col" data-slot="today-session-list">
      {foldsDone && (
        <FoldRow
          controls={SESSION_LIST_ID}
          label={doneLabel}
          mark={done.some((block) => block.status === "completed") ? "done" : "skipped"}
          onToggle={() => setDoneOpen((open) => !open)}
          open={doneOpen}
          ref={doneFoldRef}
        />
      )}

      <ol className="flex flex-col" id={SESSION_LIST_ID} ref={listRef}>
        {(!foldsDone || doneOpen) &&
          done.map((block) => (
            <BlockRow
              block={block}
              isNext={false}
              key={block.position}
              onSkipChange={onSkipChange}
              showSubject={showSubject}
            />
          ))}

        {before.map((block) => (
          <BlockRow
            block={block}
            isNext={false}
            key={block.position}
            onSkipChange={onSkipChange}
            showSubject={showSubject}
          />
        ))}

        {next && (
          <BlockRow block={next} isNext onSkipChange={onSkipChange} showSubject={showSubject} />
        )}

        {(moreOpen ? after : after.slice(0, folded.shown)).map((block) => (
          <BlockRow
            block={block}
            isNext={false}
            key={block.position}
            onSkipChange={onSkipChange}
            opens={opens}
            showSubject={showSubject}
          />
        ))}

        {lessonsAhead && (moreOpen || !folded.folds) && <ComingLessonsRow />}
      </ol>

      {folded.folds && (
        <FoldRow
          controls={SESSION_LIST_ID}
          label={moreOpen ? t("Show less") : moreLabel}
          onToggle={toggleMore}
          open={moreOpen}
        />
      )}
    </div>
  );
}

function useNextBlock(): DayStep | null {
  const { today } = useTodayScreen();
  const { blocks, nextPosition } = today.session;

  return blocks.find((block) => block.position === nextPosition) ?? null;
}

export function TodaySession({ className }: { className?: string }) {
  const next = useNextBlock();

  return (
    <div className={cn("relative flex min-w-0 flex-col", className)} data-slot="today-session">
      <DayProgress />

      <div className="mt-3 flex flex-col first:mt-0 empty:hidden" data-slot="today-list">
        <SessionQueue next={next} />
      </div>

      {/* After the list, the line's top hairline closes the last row; with no list, it opens the day. */}
      <TodayDayStatus className="mt-3 first:mt-0 [[data-slot=today-list]+&]:mt-0" />
      <TodayUpNext className="mt-6" />
    </div>
  );
}
