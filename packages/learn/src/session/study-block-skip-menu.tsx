"use client";

import { type GoalStop, type StopKind } from "@zoonk/core/sets/set-contract";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import { CalendarPlusIcon, CircleStopIcon, FastForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useTransition } from "react";
import { TaskHeaderMenu } from "../_components/task-header";
import { type DayStep, type StudyBlock } from "./session-types";
import { useBlockTitle } from "./use-block-copy";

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

const NOUN_BY_KIND: Readonly<Record<StudyBlock["kind"], SkipNoun>> = {
  checkpoint: "challenge",
  learn: "lesson",
  practice: "practice",
  produce: "writing",
  review: "review",
};

const NOUN_BY_STOP: Readonly<Record<StopKind, SkipNoun>> = {
  call: "call",
  essay: "writing",
  lesson: "lesson",
  mock: "mock",
  practice: "practice",
  review: "review",
  test: "test",
  trickster: "challenge",
};

/** A block's noun from its kind alone, for a task that knows no more of it. */
export function getSkipNounOfKind(kind: StudyBlock["kind"]): SkipNoun {
  return NOUN_BY_KIND[kind];
}

export function getSkipNoun(
  block: Pick<StudyBlock, "checkpoint" | "fullReview" | "kind">,
): SkipNoun {
  if (block.checkpoint?.call) {
    return "call";
  }

  return block.fullReview ? "review" : getSkipNounOfKind(block.kind);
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
  putBack = false,
}: {
  noun: SkipNoun;
  onSelect: () => Promise<void>;
  putBack?: boolean;
}) {
  const t = useExtracted();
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
      {putBack ? <CalendarPlusIcon aria-hidden="true" /> : <FastForwardIcon aria-hidden="true" />}
      {putBack ? t("Put back today") : skipLabels[noun]}
    </DropdownMenuItem>
  );
}

/** Only the old day's Up next has it: the day ends here, and what's left waits on Today. */
function StopForTodayItem({
  disabled = false,
  onSelect,
}: {
  disabled?: boolean;
  onSelect: () => Promise<void>;
}) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenuItem
      disabled={disabled || pending}
      onClick={() =>
        startTransition(async () => {
          await safeAsync(onSelect);
        })
      }
    >
      <CircleStopIcon aria-hidden="true" />
      {t("Stop for today")}
    </DropdownMenuItem>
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
  disabled = false,
  label,
}: {
  beforeSkip?: () => Promise<boolean>;
  canSkip?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  const offer = useStudyBlockSkip();

  if (!offer || disabled || !canSkip) {
    return null;
  }

  return (
    <TaskHeaderMenu label={label}>
      <TaskStudyBlockSkipItem beforeSkip={beforeSkip} />
    </TaskHeaderMenu>
  );
}

/** A step's own menu: its skip, and on Up next the day's stop once the day has begun. */
export function NamedStudyBlockSkipMenu({
  block,
  onSelect,
  onStop,
  row = false,
  stopDisabled = false,
}: {
  block: DayStep;
  onSelect: ((block: DayStep) => Promise<void>) | undefined;
  onStop?: () => void;
  row?: boolean;
  stopDisabled?: boolean;
}) {
  const t = useExtracted();
  const title = useBlockTitle();
  const skips = Boolean(block.skip && onSelect);

  if (!skips && !onStop) {
    return null;
  }

  return (
    <TaskHeaderMenu label={t("More options for {title}", { title: title(block) })} row={row}>
      {skips && onSelect && (
        <StudyBlockSkipItem
          noun={getSkipNoun(block)}
          onSelect={() => onSelect(block)}
          putBack={block.skip === "putBack"}
        />
      )}

      {onStop && <StopForTodayItem disabled={stopDisabled} onSelect={async () => onStop()} />}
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
  onSkip: ((stop: GoalStop) => Promise<void>) | undefined;
  row?: boolean;
  stop: GoalStop;
  title: string;
}) {
  const t = useExtracted();

  return (
    stop.canSkip &&
    onSkip && (
      <TaskHeaderMenu label={t("More options for {title}", { title })} row={row}>
        <StudyBlockSkipItem noun={NOUN_BY_STOP[stop.kind]} onSelect={() => onSkip(stop)} />
      </TaskHeaderMenu>
    )
  );
}
