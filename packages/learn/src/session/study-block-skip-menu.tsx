"use client";

import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import { CalendarMinusIcon, CalendarPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { createContext, use, useTransition } from "react";
import { TaskHeaderMenu } from "../_components/task-header";
import { type DayStep, type StudyBlock } from "./session-types";
import { useBlockTitle } from "./use-block-copy";

type SkipStudyBlock = (beforeSkip?: () => Promise<boolean>) => Promise<void>;

/** What a skip takes off the day, named as its screen names it, so "this" never reads as one question. */
export type SkipNoun = "call" | "challenge" | "lesson" | "practice" | "review" | "writing";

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

/** A block's noun from its kind alone, for a task that knows no more of it. */
export function getSkipNounOfKind(kind: StudyBlock["kind"]): SkipNoun {
  return NOUN_BY_KIND[kind];
}

/** A language unit's challenge is a live call (no questions); a weekly challenge never is one. */
export function getSkipNoun(
  block: Pick<StudyBlock, "checkpoint" | "fullReview" | "kind" | "questions">,
): SkipNoun {
  const { checkpoint } = block;

  if (checkpoint && !checkpoint.mock && checkpoint.kind !== "weekly" && block.questions === 0) {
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

/** The task's own skip, inside a menu that holds other items; nothing when the task can't be skipped. */
export function TaskStudyBlockSkipItem({ beforeSkip }: { beforeSkip?: () => Promise<boolean> }) {
  const offer = useStudyBlockSkip();

  if (!offer) {
    return null;
  }

  return <StudyBlockSkipItem noun={offer.noun} onSelect={() => offer.skip(beforeSkip)} />;
}

export function TaskStudyBlockSkipMenu({
  beforeSkip,
  disabled = false,
  label,
}: {
  beforeSkip?: () => Promise<boolean>;
  disabled?: boolean;
  label?: string;
}) {
  const offer = useStudyBlockSkip();

  if (!offer || disabled) {
    return null;
  }

  return (
    <TaskHeaderMenu label={label}>
      <TaskStudyBlockSkipItem beforeSkip={beforeSkip} />
    </TaskHeaderMenu>
  );
}

export function NamedStudyBlockSkipMenu({
  block,
  onSelect,
  row = false,
}: {
  block: DayStep;
  onSelect: ((block: DayStep) => Promise<void>) | undefined;
  row?: boolean;
}) {
  const t = useExtracted();
  const title = useBlockTitle();

  if (!block.skip || !onSelect) {
    return null;
  }

  return (
    <TaskHeaderMenu label={t("More options for {title}", { title: title(block) })} row={row}>
      <StudyBlockSkipItem
        noun={getSkipNoun(block)}
        onSelect={() => onSelect(block)}
        putBack={block.skip === "putBack"}
      />
    </TaskHeaderMenu>
  );
}
