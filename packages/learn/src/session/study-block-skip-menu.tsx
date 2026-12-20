"use client";

import { type GoalStop, type StopKind } from "@zoonk/core/stops/goal-next-contract";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import { FastForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useTransition } from "react";
import { QuestionSecondAction } from "../_components/question-actions";
import { TaskHeaderMenu } from "../_components/task-header";

type SkipStudyBlock = (beforeSkip?: () => Promise<boolean>) => Promise<void>;

/** What a skip leaves, named as its screen names it, so "this" never reads as one question. */
export type SkipNoun =
  | "call"
  | "challenge"
  | "lesson"
  | "mock"
  | "practice"
  | "review"
  | "test"
  | "writing";

type StudyBlockSkipOffer = { noun: SkipNoun; skip: SkipStudyBlock };

export const StudyBlockSkipContext = createContext<StudyBlockSkipOffer | null>(null);

export function useStudyBlockSkip() {
  return use(StudyBlockSkipContext);
}

const NOUN_BY_STOP: Readonly<Record<StopKind, SkipNoun>> = {
  call: "call",
  essay: "writing",
  lesson: "lesson",
  mistakes: "practice",
  mock: "mock",
  practice: "practice",
  review: "review",
  test: "test",
  trickster: "challenge",
};

export function getSkipNoun({ kind }: Pick<GoalStop, "kind">): SkipNoun {
  return NOUN_BY_STOP[kind];
}

function useSkipLabels(): Readonly<Record<SkipNoun, string>> {
  const t = useExtracted();

  return {
    call: t("Skip this call"),
    challenge: t("Skip this challenge"),
    lesson: t("Skip this lesson"),
    mock: t("Skip this mock exam"),
    practice: t({
      description: "A menu item that skips a set of practice questions.",
      message: "Skip this practice",
    }),
    review: t({
      description: "A menu item that skips a review of what the learner studied before.",
      message: "Skip this review",
    }),
    test: t("Skip this test"),
    writing: t({
      description: "A menu item that skips a writing exercise, or an exam's written answer.",
      message: "Skip this writing",
    }),
  };
}

export function StudyBlockSkipItem({
  noun,
  onSelect,
}: {
  noun: SkipNoun;
  onSelect: () => Promise<void>;
}) {
  const skipLabels = useSkipLabels();
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenuItem
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await safeAsync(onSelect);
        })
      }
    >
      <FastForwardIcon aria-hidden="true" />
      {skipLabels[noun]}
    </DropdownMenuItem>
  );
}

/** Skip beside a stop's "Try again": one that couldn't be written holds nobody up. */
export function SkipAction({
  disabled = false,
  skip,
}: {
  disabled?: boolean;
  skip: () => Promise<void>;
}) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  return (
    <QuestionSecondAction
      busy={pending}
      disabled={disabled}
      focusableWhenDisabled
      onClick={() => startTransition(skip)}
    >
      {t("Skip")}
    </QuestionSecondAction>
  );
}

/**
 * The task's own skip, inside a menu that holds other items; nothing when the task can't be skipped.
 * `canSkip` is false once the task is too far in to skip.
 */
export function TaskStudyBlockSkipItem({
  beforeSkip,
  canSkip = true,
}: {
  beforeSkip?: () => Promise<boolean>;
  canSkip?: boolean;
}) {
  const offer = useStudyBlockSkip();

  return (
    offer &&
    canSkip && <StudyBlockSkipItem noun={offer.noun} onSelect={() => offer.skip(beforeSkip)} />
  );
}

export function TaskStudyBlockSkipMenu({
  beforeSkip,
  canSkip = true,
  children,
  disabled = false,
  label,
}: {
  beforeSkip?: () => Promise<boolean>;
  canSkip?: boolean;
  children?: React.ReactNode;
  disabled?: boolean;
  label?: string;
}) {
  const offer = useStudyBlockSkip();

  if ((!offer && !children) || disabled || !canSkip) {
    return null;
  }

  return (
    <TaskHeaderMenu label={label}>
      {children}
      <TaskStudyBlockSkipItem beforeSkip={beforeSkip} />
    </TaskHeaderMenu>
  );
}

/** A stop's own menu, which holds its skip; nothing for a stop that can't be skipped. */
export function StopSkipMenu({
  onSkip,
  row = false,
  stop,
  title,
}: {
  onSkip: (() => Promise<void>) | undefined;
  row?: boolean;
  stop: GoalStop;
  title: string;
}) {
  const t = useExtracted();

  return (
    stop.canSkip &&
    onSkip && (
      <TaskHeaderMenu label={t("More options for {title}", { title })} row={row}>
        <StudyBlockSkipItem noun={getSkipNoun(stop)} onSelect={onSkip} />
      </TaskHeaderMenu>
    )
  );
}
