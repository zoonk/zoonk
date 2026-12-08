"use client";

import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import { CalendarMinusIcon, CalendarPlusIcon, CircleStopIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useTransition } from "react";
import { TaskHeaderMenu } from "../_components/task-header";
import { type DayStep, type StudyBlock } from "./session-types";
import { useBlockTitle } from "./use-block-copy";

type SkipStudyBlock = (beforeSkip?: () => Promise<boolean>) => Promise<void>;

/** What a skip takes off the day, named as its screen names it, so "this" never reads as one question. */
export type SkipNoun =
  | "call"
  | "challenge"
  | "lesson"
  | "practice"
  | "review"
  | "unitCall"
  | "writing";

/** `stop` ends the day from inside the task, where the task belongs to a day already begun. */
type StudyBlockSkipOffer = { noun: SkipNoun; skip: SkipStudyBlock; stop?: SkipStudyBlock };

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

/** A block's noun from its kind alone, for a task that knows no more of it. */
export function getSkipNounOfKind(kind: StudyBlock["kind"]): SkipNoun {
  return NOUN_BY_KIND[kind];
}

export function getSkipNoun(
  block: Pick<StudyBlock, "checkpoint" | "fullReview" | "kind">,
): SkipNoun {
  // A unit's call skipped is settled: it doesn't come back another day.
  if (block.checkpoint?.unitCall) {
    return "unitCall";
  }

  if (block.checkpoint?.call) {
    return "call";
  }

  return block.fullReview ? "review" : getSkipNounOfKind(block.kind);
}

function useSkipLabels(): Readonly<Record<SkipNoun, string>> {
  const t = useExtracted();

  return {
    call: t("Skip this call for today"),
    challenge: t("Skip this challenge for today"),
    lesson: t("Skip this lesson for today"),
    practice: t({
      description: "A menu item that takes a practice block off today's study plan.",
      message: "Skip this practice for today",
    }),
    review: t({
      description: "A menu item that takes a review block off today's study plan.",
      message: "Skip this review for today",
    }),
    unitCall: t({
      description:
        "A menu item that skips the short live call after a unit. It doesn't come back another day.",
      message: "Skip this call",
    }),
    writing: t({
      description:
        "A menu item that takes a writing exercise, or an exam's written answer, off today's study plan.",
      message: "Skip this writing for today",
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
      {putBack ? <CalendarPlusIcon aria-hidden="true" /> : <CalendarMinusIcon aria-hidden="true" />}
      {putBack ? t("Put back today") : skipLabels[noun]}
    </DropdownMenuItem>
  );
}

/** The day's other way out of a task: the day ends here, and what's left waits on Today. */
export function StopForTodayItem({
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
 * The task's own skip and the day's stop, inside a menu that holds other items; nothing when the
 * task can't be skipped. `canSkip` is false once the task is too far in to take off the day.
 */
export function TaskStudyBlockSkipItem({
  beforeSkip,
  canSkip = true,
}: {
  beforeSkip?: () => Promise<boolean>;
  canSkip?: boolean;
}) {
  const offer = useStudyBlockSkip();
  const stop = offer?.stop;

  if (!offer) {
    return null;
  }

  return (
    <>
      {canSkip && <StudyBlockSkipItem noun={offer.noun} onSelect={() => offer.skip(beforeSkip)} />}
      {stop && <StopForTodayItem onSelect={() => stop(beforeSkip)} />}
    </>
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

  if (!offer || disabled || (!canSkip && !offer.stop)) {
    return null;
  }

  return (
    <TaskHeaderMenu label={label}>
      <TaskStudyBlockSkipItem beforeSkip={beforeSkip} canSkip={canSkip} />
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
