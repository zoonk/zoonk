"use client";

import { Button } from "@zoonk/ui/components/button";
import { FastForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SubjectLabel } from "../_components/subject-label";
import { TestOutStartStatus, useTestOutStart } from "../_components/test-out-start-link";
import { type DayStep } from "../session/session-types";
import { useWritingLine } from "../writing/writing-header";
import { useTodayScreen } from "./today-context";
import { useBlockSubject } from "./use-row-label";
import { useStepGettingReady } from "./use-today-copy";

/** "Take the test" on the next block, where the test can replace its chapter. */
function TestOutButton({ chapterId }: { chapterId: string }) {
  const t = useExtracted();
  const { actions } = useTodayScreen();

  const { isPending, opening, result, start } = useTestOutStart(() =>
    actions.startTestOut(chapterId),
  );

  return (
    <>
      <Button
        busy={opening}
        className="bg-background ms-auto"
        data-slot="today-test-out"
        onClick={start}
        size="sm"
        variant="outline"
      >
        <FastForwardIcon aria-hidden="true" data-icon="inline-start" />
        {t("Take the test")}
      </Button>
      <TestOutStartStatus
        className="basis-full empty:hidden"
        compact
        isPending={isPending}
        result={result}
      />
    </>
  );
}

/**
 * A narrow goal's next lesson says what it settles in the learner's question, before they start
 * it: the lesson itself was written for everyone who needs that skill.
 */
export function NextConnection({ block }: { block: DayStep }) {
  const isGettingReady = useStepGettingReady();

  if (
    block.kind !== "learn" ||
    block.reinforcement ||
    !block.goalConnection ||
    isGettingReady(block)
  ) {
    return null;
  }

  return (
    <p
      className="text-muted-foreground pointer-events-none relative z-1 ps-7 text-xs leading-4 text-pretty"
      data-slot="today-next-connection"
    >
      {block.goalConnection}
    </p>
  );
}

/** The next block's second line: its subject where the day mixes subjects, and its test. */
export function NextLine({ block, showSubject }: { block: DayStep; showSubject: boolean }) {
  const subject = useBlockSubject()(block);
  const writingLine = useWritingLine();
  const refusal = block.writingAvailability?.status === "tomorrow" ? writingLine(block) : null;
  const chip = (showSubject || block.subjectExtra) && subject;
  const test = block.canTestOut && block.chapterId;

  if (!chip && !test && !refusal) {
    return null;
  }

  return (
    <div
      className="relative z-1 flex min-h-7.5 flex-wrap items-center gap-2 ps-7"
      data-slot="today-next-line"
    >
      {chip && (
        <SubjectLabel className="bg-surface-3 text-foreground" subject="general">
          {subject}
        </SubjectLabel>
      )}
      {refusal && <span className="text-muted-foreground text-xs leading-4">{refusal}</span>}
      {test && <TestOutButton chapterId={test} />}
    </div>
  );
}
