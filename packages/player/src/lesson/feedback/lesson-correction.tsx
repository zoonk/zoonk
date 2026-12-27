"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { fillBlankSentence } from "@zoonk/core/player/contracts/check-answer";
import { type AnswerDiffPart, AnswerDiffParts } from "@zoonk/learn/_components/answer-diff-parts";
import { getVerdictReason } from "@zoonk/learn/_utils/verdict-reason";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useEffect, useState } from "react";
import { diagramMixUps } from "../../activities/labeled-diagram/labeled-diagram-model";
import { diffAnswer, placeCorrections } from "../_utils/answer-diff";
import { isDrawnBoard } from "../_utils/drawn-steps";
import { LESSON_CONTENT_ID } from "../_utils/lesson-focus";
import { type LessonStepResult, type PlayableLibraryStep } from "../lesson-player-types";
import { type ShownVerdict } from "./lesson-verdict";

function getChoiceOptions(step: PlayableLibraryStep) {
  if (step.kind === "check") {
    return step.content.options;
  }

  if (step.kind === "multipleChoice") {
    return parseStepContent("multipleChoice", step.exercise.content).options.map(
      ({ feedback, ...option }) => ({ ...option, reason: feedback.trim() }),
    );
  }

  return step.kind === "activity" && step.content.check.kind === "choice"
    ? step.content.check.options
    : [];
}

function getPickedId({ answer }: ShownVerdict): string | null {
  if (answer?.kind === "check") {
    return answer.optionId;
  }

  if (answer?.kind === "multipleChoice") {
    return answer.selectedOptionId;
  }

  return answer?.kind === "activity" && answer.answer.kind === "choice"
    ? answer.answer.optionId
    : null;
}

export function getPickedText(shown: ShownVerdict) {
  const picked = getPickedId(shown);

  return (
    shown.result.answerText ??
    getChoiceOptions(shown.step).find((option) => option.id === picked)?.text
  );
}

/** A miss's feedback is about the learner's pick, so under the right answer it would read as false. */
export function getRightReason(shown: ShownVerdict): string | null {
  const { result, step } = shown;

  if (!result.checked || result.isCorrect || !getPickedId(shown)) {
    return null;
  }

  const right = getChoiceOptions(step).find((option) => option.isCorrect);

  return right?.text === result.correctAnswer && right.reason !== result.feedback
    ? right.reason || null
    : null;
}

function getActivityReason(shown: ShownVerdict) {
  const { answer, result, step } = shown;

  if (shown.fixing || !result.checked || step.kind !== "activity") {
    return null;
  }

  if (step.content.template === "formulaModel" && step.content.practice) {
    return { more: false, reason: result.feedback };
  }

  if (result.isCorrect || answer?.kind !== "activity") {
    return null;
  }

  if (step.content.template === "labeledDiagram") {
    const [miss] = diagramMixUps({ answer: answer.answer, fields: step.content.fields });
    // With no note for this pair, the first sentence may explain a different spot.
    return { more: false, reason: miss?.feedback ?? result.feedback };
  }

  if (
    step.content.template === "categorize" &&
    answer.answer.kind === "assignment" &&
    result.expected?.kind === "interaction" &&
    result.expected.answer.kind === "assignment"
  ) {
    const actual = answer.answer.pairs;
    const expected = result.expected.answer.pairs;

    const miss = step.content.fields.items.find((item) => actual[item.id] !== expected[item.id]);

    if (miss) {
      return {
        card: miss.text,
        more: false,
        reason: result.expected.reasons?.[miss.id] ?? miss.why,
      };
    }
  }

  return null;
}

export function getBarReason(
  shown: ShownVerdict,
  language: string,
): { card?: string; more: boolean; reason: string | null } {
  if (isDrawnBoard(shown.step)) {
    return { more: false, reason: shown.result.feedback };
  }

  const reason = getActivityReason(shown);

  if (reason) {
    return reason;
  }

  return getVerdictReason({ feedback: getBarFeedback(shown), language });
}

function getBarFeedback(shown: ShownVerdict) {
  const { result, step } = shown;

  if (shown.fixing) {
    return null;
  }

  if (!result.checked) {
    return result.answerText === null ? result.feedback : null;
  }

  // The lesson's reason explains its own reply; beside another right one it reads in Explain.
  if (step.kind === "reply" && result.isCorrect && result.correctAnswer) {
    return null;
  }

  return getRightReason(shown) ?? result.feedback;
}

export function useVisibleCorrection({ result, step }: ShownVerdict) {
  const [visible, setVisible] = useState<string | null>(null);

  const eligible =
    result.checked &&
    !result.isCorrect &&
    result.correctAnswer &&
    (step.kind === "check" ||
      step.kind === "hook" ||
      (step.kind === "activity" && step.content.check.kind === "choice"));

  useEffect(() => {
    if (!eligible) {
      return;
    }

    const content = document.querySelector(`#${LESSON_CONTENT_ID}`);
    const bar = content?.querySelector("[data-slot=bottom-bar]");

    const option = content?.querySelector(
      "[data-slot=player-choice-scene-options] [data-result=right] [data-slot=player-choice-scene-option-text]",
    );

    const row = option?.closest("[data-slot=answer-option]");

    if (
      !content ||
      !bar ||
      !row ||
      option?.textContent?.replaceAll("\u00A0", " ") !== result.correctAnswer
    ) {
      return;
    }

    const measure = () => {
      const box = row.getBoundingClientRect();
      const frame = content.getBoundingClientRect();
      const bottom = Math.min(frame.bottom, bar.getBoundingClientRect().top);

      const shown =
        box.height > 0 &&
        box.top >= frame.top &&
        box.bottom <= bottom &&
        box.left >= frame.left &&
        box.right <= frame.right;

      setVisible(shown ? step.id : null);
    };

    const observer = new ResizeObserver(measure);
    observer.observe(content);
    observer.observe(bar);
    observer.observe(row);
    content.addEventListener("scroll", measure);

    return () => {
      observer.disconnect();
      content.removeEventListener("scroll", measure);
    };
  }, [eligible, result.correctAnswer, step.id]);

  return eligible && visible === step.id;
}

export function revealsGuess(shown: ShownVerdict, answer: BarAnswer | null, reason: string | null) {
  return (
    shown.step.kind === "hook" &&
    answer?.kind === "text" &&
    reason?.startsWith(answer.text) &&
    /^(?:$|[.!?。！？](?:\s|$))/u.test(reason.slice(answer.text.length))
  );
}
/** Past this, a right answer is a passage to read in Explain, not the bar's one line. */
export const ANSWER_LENGTH = 120;

const SENTENCE_KINDS = new Set<PlayableLibraryStep["kind"]>([
  "fillBlank",
  "listening",
  "reading",
  "reply",
  "spokenAnswer",
  "typedAnswer",
]);

/** The sentence as the learner left it: a filled blank's words alone say nothing of where they went. */
function getWrittenAnswer({ answer, result, step }: ShownVerdict): string | null {
  if (step.kind === "fillBlank" && answer?.kind === "fillBlank") {
    const { template } = parseStepContent("fillBlank", step.exercise.content);
    return fillBlankSentence(template, answer.userAnswers);
  }

  return result.answerText;
}

export type BarAnswer =
  | { kind: "diff"; parts: AnswerDiffPart[] }
  | { kind: "missing"; text: string }
  | { kind: "text"; text: string };

function getPlacedCorrections(shown: ShownVerdict): AnswerDiffPart[] | null {
  const { result, step } = shown;
  const written = SENTENCE_KINDS.has(step.kind) ? getWrittenAnswer(shown) : null;

  return written && result.corrections.length > 0
    ? placeCorrections({ answer: written, corrections: result.corrections })
    : null;
}

function getMissAnswer(shown: ShownVerdict): BarAnswer | null {
  const { result } = shown;
  const written = SENTENCE_KINDS.has(shown.step.kind) ? getWrittenAnswer(shown) : null;
  const placed = getPlacedCorrections(shown);

  if (placed) {
    return { kind: "diff", parts: placed };
  }

  if (result.correctAnswer && result.correctAnswer.length <= ANSWER_LENGTH) {
    const parts = written ? diffAnswer({ answer: written, correct: result.correctAnswer }) : null;
    return parts ? { kind: "diff", parts } : { kind: "text", text: result.correctAnswer };
  }

  const missed = result.keyPoints?.find((point) => !point.met);
  return missed ? { kind: "missing", text: missed.text } : null;
}

/**
 * What the bar's heaviest line says: on a miss the right answer, with the learner's slip struck in
 * it where they wrote the sentence. A match board marks each pair itself, so it has none.
 */
export function getBarAnswer(shown: ShownVerdict): BarAnswer | null {
  const { fixing, result, step } = shown;

  if (fixing || step.kind === "matchColumns") {
    return null;
  }

  if (!result.checked) {
    return result.correctAnswer && result.correctAnswer.length <= ANSWER_LENGTH
      ? { kind: "text", text: result.correctAnswer }
      : null;
  }

  if (result.isCorrect) {
    return result.spelling ? { kind: "text", text: result.spelling } : null;
  }

  return getMissAnswer(shown);
}

/** The corrections the answer doesn't already show in the learner's own sentence. */
export function getUnplacedCorrections(shown: ShownVerdict): LessonStepResult["corrections"] {
  const placed = getBarAnswer(shown)?.kind === "diff" && getPlacedCorrections(shown);
  return placed ? [] : shown.result.corrections;
}

export function BarAnswerText({ answer }: { answer: BarAnswer }) {
  return answer.kind === "diff" ? (
    <AnswerDiffParts parts={answer.parts} />
  ) : (
    <LessonRichText text={answer.text} />
  );
}
