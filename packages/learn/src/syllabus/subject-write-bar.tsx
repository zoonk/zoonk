"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DETAIL_PRIMARY_CLASS } from "../_components/detail-page";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { useFormatDuration } from "../_utils/time-format";
import { useFormatScore } from "../essay/essay-labels";
import { useExamQuestionCount } from "../exam/use-exam-question-count";
import { useMinimumLine } from "../exam/use-subject-score";
import { LearnLink } from "../learn-link";
import { ChooseOnToday, ChooseOnTodayLink, useChoiceSentence } from "../writing/writing-choice";
import { useWritingTaskName } from "../writing/writing-header";
import { useGradingReturnsLine } from "../writing/writing-labels";
import { type WrittenSubject } from "./subject-written-score";

/**
 * What the test asks for: its questions, their line limit when they share one, its points, its time
 * and its minimum, which the estimated score shows once there is one.
 */
export function useWrittenFacts() {
  const t = useExtracted();
  const minimumLine = useMinimumLine();
  const questionCount = useExamQuestionCount();
  const formatScore = useFormatScore();
  const formatDuration = useFormatDuration();

  return function writtenFacts({ minutes, points, questions }: WrittenSubject): string[] {
    const limits = new Set(points.tasks.map((task) => task.writingTask?.lines ?? null));
    const [lines] = limits.size === 1 ? limits : [];

    return [
      questions && questionCount(questions),
      lines && t("{lines, plural, one {Up to # line} other {Up to # lines}}", { lines }),
      points.max !== null && t("{points} points", { points: formatScore(points.max) }),
      minutes && formatDuration(minutes),
      !points.range && minimumLine(points),
    ].filter((fact) => typeof fact === "string");
  };
}

type WriteAction = NonNullable<WrittenSubject["writeActions"]>[number];

type Writing = {
  essayHref: (blockId: string) => string;
  write: (taskKey?: string) => Promise<boolean>;
  written: WrittenSubject;
};

/** Starts a task and opens it, busy until the page leaves or it couldn't start. */
function useStartWriting(write: Writing["write"]) {
  const [busy, setBusy] = useState(false);

  return {
    busy,
    start: async (taskKey?: string) => {
      setBusy(true);

      if (!(await write(taskKey))) {
        setBusy(false);
      }
    },
  };
}

/** Core lists the one written longest ago first. Without a key the goal would pick any paper's. */
function findOpenTask(actions: readonly WriteAction[]): WriteAction | undefined {
  return actions.find(({ availability }) => availability.status === "available");
}

function findUnfinishedBlock(actions: readonly WriteAction[]): string | undefined {
  return actions.find(({ availability }) => availability.status === "continue")?.blockId;
}

const SECOND_CLASS = "min-w-0 flex-none px-5";

/**
 * Writing, beside the next lesson of a subject the exam also asks in writing: knowing it comes
 * first. It's away while there's nothing to write, as when today's grading is used.
 */
export function WriteBesideLesson({ essayHref, write, written }: Writing) {
  const t = useExtracted();
  const { busy, start } = useStartWriting(write);
  const actions = written.writeActions ?? [];
  const unfinished = findUnfinishedBlock(actions);
  const next = findOpenTask(actions);

  if (unfinished) {
    return (
      <LearnLink
        className={cn(buttonVariants({ size: "lg", variant: "outline" }), SECOND_CLASS)}
        href={essayHref(unfinished)}
      >
        {t("Write")}
      </LearnLink>
    );
  }

  return (
    next && (
      <Button
        busy={busy}
        className={SECOND_CLASS}
        onClick={() => start(next.taskKey)}
        size="lg"
        variant="outline"
      >
        {t("Write")}
      </Button>
    )
  );
}

/**
 * The exam choices some of the part's tasks wait for, and whether every task does, so there's
 * nothing to write until they're made.
 */
function getPendingChoice(
  written: WrittenSubject,
): { all: boolean; groups: string[]; task?: WriteAction } | null {
  const actions = written.writeActions ?? [];

  const groups = actions.flatMap(({ availability }) =>
    availability.status === "needsChoice" ? availability.choiceGroups : [],
  );

  const all = actions.every(({ availability }) => availability.status === "needsChoice");

  const waiting = actions.filter(({ availability }) => availability.status === "needsChoice");
  const [only] = waiting;

  const task = waiting.length === 1 ? only : undefined;

  return groups.length > 0 ? { all, groups: [...new Set(groups)], task } : null;
}

/** When grading is used up for today on every task that waits for no exam choice, the first day one returns. */
function getReturnsOn(actions: readonly WriteAction[]): string | null {
  const ready = actions.filter(({ availability }) => availability.status !== "needsChoice");

  const days = ready.flatMap(({ availability }) =>
    availability.status === "tomorrow" ? [availability.returnsOn] : [],
  );

  return days.length === ready.length ? (days.toSorted()[0] ?? null) : null;
}

/**
 * A written part's main action is writing. An unfinished task opens where it was left, and once the
 * day's grading is used the bar says when it returns instead of offering a tap that would be refused.
 */
export function WriteBottomBar({
  ask,
  essayHref,
  write,
  written,
}: Writing & { ask?: React.ReactNode }) {
  const t = useExtracted();
  const gradingReturns = useGradingReturnsLine();
  const taskName = useWritingTaskName();
  const choiceSentence = useChoiceSentence();
  const { busy, start } = useStartWriting(write);
  const actions = written.writeActions ?? [];
  const unfinished = findUnfinishedBlock(actions);

  if (unfinished) {
    return (
      <BottomBar>
        <BottomBarActions ask={ask}>
          <EnterLink className={DETAIL_PRIMARY_CLASS} href={essayHref(unfinished)} size="lg">
            {t("Continue")}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    );
  }

  const choice = getPendingChoice(written);
  const waiting = choice?.task;

  const waitingName =
    waiting &&
    taskName({
      task: waiting.writingTask,
      title: written.points.tasks.find(({ key }) => key === waiting.taskKey)?.name ?? "",
    });

  if (choice?.all) {
    return (
      <BottomBar
        note={
          <p className="text-muted-foreground text-pretty">
            {choiceSentence({ choiceGroups: choice.groups })}
          </p>
        }
      >
        <BottomBarActions ask={ask}>
          <ChooseOnTodayLink choiceGroups={choice.groups} />
        </BottomBarActions>
      </BottomBar>
    );
  }

  const choiceNote = choice && <ChooseOnToday choiceGroups={choice.groups} task={waitingName} />;

  const returnsOn = getReturnsOn(actions);

  if (returnsOn) {
    return (
      <BottomBar note={choiceNote}>
        <BottomBarActions ask={ask}>
          <p className="text-muted-foreground flex min-h-11 items-center justify-center gap-2 text-sm lg:justify-end">
            <ClockIcon aria-hidden="true" className="size-4" />
            {gradingReturns(returnsOn)}
          </p>
        </BottomBarActions>
      </BottomBar>
    );
  }

  return (
    <BottomBar note={choiceNote}>
      <BottomBarActions ask={ask}>
        <EnterButton
          busy={busy}
          className={DETAIL_PRIMARY_CLASS}
          onClick={() => start(findOpenTask(actions)?.taskKey)}
          size="lg"
        >
          {t("Write")}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
