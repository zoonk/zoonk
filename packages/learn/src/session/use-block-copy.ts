"use client";

import { useExtracted } from "next-intl";
import { useUnitCallName } from "../language/conversation/use-unit-call-name";
import { useShortList } from "../plan/use-short-list";
import { useWritingLine, useWritingTaskTitle } from "../writing/writing-header";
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

function isWeeklyCall({ checkpoint }: Pick<BlockCopyInput, "checkpoint">): boolean {
  return checkpoint?.call === true && checkpoint.kind === "weekly";
}

function useWeeklyCallLine(): string {
  const t = useExtracted();

  return t({
    description:
      'Under "Conversation": this week\'s item is a live voice call in the language being learned, not questions.',
    message: "A live call",
  });
}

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

function useMapCount() {
  const t = useExtracted();

  return (count: number): string =>
    t({
      description: 'Under "Mind maps", a study step: how many mind maps the learner reviews.',
      message: "{count, plural, one {# map} other {# maps}}",
      values: { count },
    });
}

export function hasCapsules(block: Pick<StudyBlock, "capsules" | "kind">): boolean {
  return block.kind === "review" && block.capsules.length > 0;
}

function practisesTopics(
  block: Pick<BlockCopyInput, "fullReview" | "kind" | "mistakesOnly" | "topics">,
): boolean {
  return (
    block.kind === "practice" && block.topics.length > 0 && !block.fullReview && !block.mistakesOnly
  );
}

/**
 * Why a block the plan added for the learner's mistakes is on the day. It never counts: a count can
 * be false by the time it's read.
 */
export function useRemedialLine() {
  const t = useExtracted();

  return function remedialLine(
    block: Pick<BlockCopyInput, "patternId" | "questions" | "returning" | "screen" | "status">,
  ): string | null {
    if (isAlreadyFixed(block)) {
      return null;
    }

    if (block.screen === "mistakesPractice") {
      return t({
        description:
          'Under "Fix 3 mistakes", a step of the day that practices questions the learner got wrong.',
        message: "Questions you missed before",
      });
    }

    if (block.patternId) {
      return t("A pattern in your mistakes");
    }

    if (block.returning === "asked") {
      return t("You asked to do this lesson again");
    }

    if (block.returning === "again") {
      return t({
        description:
          "Under a lesson the learner takes again because its idea has been hard for them.",
        message: "Once more: this one's been tricky",
      });
    }

    if (block.returning === "anotherWay") {
      return t({
        description:
          "Under a short lesson that explains, in a new way, an idea the learner keeps missing.",
        message: "Another way to see it",
      });
    }

    return block.returning === "missed"
      ? t({
          description:
            "Under a short lesson written for an idea that has been hard for the learner.",
          message: "This one's been tricky",
        })
      : null;
  };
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

export function useBlockDetail() {
  const t = useExtracted();
  const mapCount = useMapCount();
  const weeklyCallLine = useWeeklyCallLine();
  const remedialLine = useRemedialLine();
  const shortList = useShortList();
  const writingLine = useWritingLine();
  const unitCallName = useUnitCallName();

  /**
   * A written task's row says when it waits for tomorrow, or that its draft is kept. A drill says
   * what it's for, since its name is the same after every lesson.
   */
  function writingDetail(block: BlockCopyInput & Pick<StudyBlock, "canDo" | "subject">) {
    return writingLine(block) ?? block.subject ?? block.canDo;
  }

  function describe(
    block: BlockCopyInput & Pick<StudyBlock, "canDo" | "goalConnection" | "subject">,
  ): string | null {
    const remedial = remedialLine(block);

    if (remedial) {
      return remedial;
    }

    if (block.maps) {
      return mapCount(block.maps.length);
    }

    if (hasCapsules(block) && block.weakest) {
      return t(
        "{count, plural, one {# question on what's been hardest for you} other {# questions on what's been hardest for you}}",
        { count: block.questions },
      );
    }

    if (hasCapsules(block)) {
      return t("{count, plural, one {# question} other {# questions}} · {titles}", {
        count: block.questions,
        titles: shortList(
          block.capsules.map((capsule) => capsule.title),
          "topics",
        ),
      });
    }

    if (block.kind === "learn") {
      // A narrow goal's lesson says what it settles in the learner's question, which its shared
      // "can do" line can't.
      return block.reinforcement
        ? t("Short lesson before the rematch")
        : (block.goalConnection ?? block.canDo);
    }

    if (block.kind === "produce") {
      return writingDetail(block);
    }

    if (block.checkpoint?.unitCall) {
      return unitCallName(block.checkpoint.unitCall).situation;
    }

    if (isWeeklyCall(block)) {
      return weeklyCallLine;
    }

    // A phase's call has no questions to count, and its name says what it is.
    if (block.questions === 0) {
      return null;
    }

    if (block.fullReview) {
      return t(
        "{count, plural, one {# question on every topic} other {# questions on every topic}}",
        { count: block.questions },
      );
    }

    if (practisesTopics(block)) {
      return t("{count, plural, one {# question} other {# questions}} · {titles}", {
        count: block.questions,
        titles: shortList(block.topics, "topics", { named: 2 }),
      });
    }

    return t({
      description:
        "[assessment-count] Number of questions in an assessment or practice activity, including questions answered.",
      message: "{count, plural, one {# question} other {# questions}}",
      values: { count: block.questions },
    });
  }

  return describe;
}
