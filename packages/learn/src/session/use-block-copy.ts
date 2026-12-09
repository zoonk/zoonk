"use client";

import { useExtracted } from "next-intl";
import { useUnitCallName } from "../language/conversation/use-unit-call-name";
import { useWritingTaskTitle } from "../writing/writing-header";
import { isAlreadyFixed } from "./block-kind";
import { type StudyBlock } from "./session-types";
import { useReviewTitle } from "./use-review-title";

type BlockCopyInput = Pick<
  StudyBlock,
  | "areas"
  | "capsules"
  | "checkpoint"
  | "estimatedMinutes"
  | "fullReview"
  | "hasWritingDraft"
  | "kind"
  | "maps"
  | "mistakesOnly"
  | "patternId"
  | "practiceNumber"
  | "questions"
  | "reinforcement"
  | "returning"
  | "screen"
  | "status"
  | "title"
  | "topics"
  | "weakest"
  | "writingAvailability"
  | "writingTask"
  | "writingUnit"
>;

/** A challenge's row has one name, from what the learner does in it. */
function useCheckpointTitle() {
  const t = useExtracted();
  const unitCallName = useUnitCallName();

  return ({ checkpoint }: Pick<BlockCopyInput, "checkpoint">): string => {
    if (checkpoint?.mock) {
      return t("Mock exam");
    }

    if (checkpoint?.unitCall) {
      return unitCallName(checkpoint.unitCall).title;
    }

    if (checkpoint?.kind === "weekly" && checkpoint.call) {
      return t({
        description:
          "The name of a study step: the week's live voice call in the language being learned.",
        message: "Conversation",
      });
    }

    if (checkpoint?.call) {
      return t({
        description: "The name of a study step: a live voice call in the language being learned.",
        message: "Call",
      });
    }

    return checkpoint?.rematch
      ? t({
          description: "The name of a study step: a second go at the Trickster's questions.",
          message: "Rematch",
        })
      : t("The Trickster");
  };
}

function hasCapsules(block: Pick<StudyBlock, "capsules" | "kind">): boolean {
  return block.kind === "review" && block.capsules.length > 0;
}

export function useBlockTitle() {
  const t = useExtracted();
  // Elsewhere "Practice" names an action; here it names a block.
  const tBlock = useExtracted("practiceBlock");
  const checkpointTitle = useCheckpointTitle();
  const reviewTitle = useReviewTitle();
  const writingTitle = useWritingTaskTitle();

  return (block: BlockCopyInput): string => {
    if (block.checkpoint) {
      return checkpointTitle(block);
    }

    if (block.maps) {
      return t({
        description: "The name of a study step that reviews mind maps the day before an exam.",
        message: "Mind maps",
      });
    }

    // The first week's warm-up is only placement's questions: it checks, it doesn't review.
    if (block.kind === "review" && !hasCapsules(block)) {
      return t("What you already know");
    }

    if (block.kind === "review" || block.fullReview) {
      return reviewTitle();
    }

    if (block.kind === "learn") {
      return block.title ?? t("New lesson");
    }

    if (isAlreadyFixed(block)) {
      return t({
        description:
          "Title when a day's practice of mistakes opens and every one of its mistakes was already fixed elsewhere.",
        message: "Already fixed",
      });
    }

    if (block.screen === "mistakesPractice") {
      return t("{count, plural, one {Fix # mistake} other {Fix # mistakes}}", {
        count: block.questions,
      });
    }

    if (block.patternId && block.title) {
      return t({
        description:
          'A study step that drills one rule the learner keeps getting wrong, titled like the day\'s other practice steps ("Practice: Fractions"). {pattern} names the rule, like "Adjective endings after der".',
        message: "Practice: {pattern}",
        values: { pattern: block.title },
      });
    }

    if (block.kind === "produce") {
      return writingTitle({ task: block.writingTask, title: block.title, unit: block.writingUnit });
    }

    if (block.mistakesOnly) {
      return t("Practice mistakes");
    }

    // A subject's practice asks only about it; any other practice mixes topics, so none names it.
    if (block.title) {
      return t({
        description:
          'A block practising one subject the learner chose. {subject} names it, like "Percentages".',
        message: "Practice: {subject}",
        values: { subject: block.title },
      });
    }

    if (block.practiceNumber) {
      return t({
        description:
          '[block-label] One of the day\'s practice blocks, numbered in the order the day lists them, like "Practice 2".',
        message: "Practice {number, number}",
        values: { number: block.practiceNumber },
      });
    }

    return tBlock({
      description: "[noun] A block of the day's practice questions, when it's the day's only one",
      message: "Practice",
    });
  };
}
