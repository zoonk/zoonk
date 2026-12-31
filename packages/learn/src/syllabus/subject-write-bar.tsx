"use client";

import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DETAIL_PRIMARY_CLASS } from "../_components/detail-page";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { useFormatDuration } from "../_utils/time-format";
import { ChooseOnToday, ChooseOnTodayLink, useChoiceSentence } from "../writing/writing-choice";
import { useWritingTaskName } from "../writing/writing-header";
import { useGradingReturnsLine } from "../writing/writing-labels";
import { writtenTaskFacts } from "../writing/written-task-facts";
import { type WrittenSubject } from "./subject-written-score";

export function useWrittenFacts({
  minutes,
  tasks,
}: Pick<WrittenSubject, "minutes" | "tasks">): string[] {
  const formatDuration = useFormatDuration();
  return [...writtenTaskFacts(tasks), ...(minutes ? [formatDuration(minutes)] : [])];
}

type WriteAction = NonNullable<WrittenSubject["writeActions"]>[number];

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
 * A written part's main action is writing: its lessons are a small part of its time. An unfinished
 * task opens where it was left, and once the day's grading is used the bar says when it returns
 * instead of offering a tap that would be refused.
 */
export function WriteBottomBar({
  ask,
  essayHref,
  write,
  written,
}: {
  ask?: React.ReactNode;
  essayHref: (blockId: string) => string;
  write: (taskKey?: string) => Promise<boolean>;
  written: WrittenSubject;
}) {
  const t = useExtracted();
  const gradingReturns = useGradingReturnsLine();
  const taskName = useWritingTaskName();
  const choiceSentence = useChoiceSentence();
  const [busy, setBusy] = useState(false);
  const actions = written.writeActions ?? [];
  const unfinished = actions.find((action) => action.availability.status === "continue");

  if (unfinished?.blockId) {
    return (
      <BottomBar>
        <BottomBarActions ask={ask}>
          <EnterLink
            className={DETAIL_PRIMARY_CLASS}
            href={essayHref(unfinished.blockId)}
            size="lg"
          >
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
  // Core lists the one written longest ago first. Without a key the goal would pick any paper's.
  const next = actions.find(({ availability }) => availability.status === "available");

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
          onClick={async () => {
            setBusy(true);

            if (!(await write(next?.taskKey))) {
              setBusy(false);
            }
          }}
          size="lg"
        >
          {t("Write")}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
