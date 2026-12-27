import { exactFractionDigitsFor } from "@zoonk/utils/localized-number";
import { countDecimalPlaces, isRoundedAnswer } from "@zoonk/utils/rounded-answer";
import { type ActivityAnswer, submittedControls } from "./activity-answer-schema";
import {
  type ActivityStepContent,
  getActivityTemplate,
  offersSolution,
} from "./activity-templates";
import { controlPlaces, controlReading, roundToPlaces } from "./control-reading";
import { matchActivityCredit } from "./match-attempts";
import { matchesExpectedAnswer } from "./templates/_utils/grade-interaction";
import { isKeyboardMelody } from "./templates/_utils/music";
import { withinTolerance } from "./templates/_utils/pattern-checks";
import { sceneResult } from "./templates/scene";

/** Control-driven practices submit positions, never a claimed output. */
export function numericSubmission(
  content: ActivityStepContent,
  answer: ActivityAnswer,
): number | null {
  const { check, fields, template } = content;

  if (check.kind !== "numeric") {
    return null;
  }

  const controls = content.practice && getActivityTemplate(template)?.controls;

  if (controls) {
    const inputs = submittedControls(answer);
    const value = inputs ? controls.submit(fields, inputs, check) : null;
    return value === null ? null : controlReading(content, value);
  }

  return answer.kind === "numeric" ? answer.value : null;
}

/** Uses the same computed answer as publishing; numeric answers also accept rounding to the typed precision. */
export function checkActivityAnswer(content: ActivityStepContent, answer: ActivityAnswer): boolean {
  const { check } = content;

  if (check.kind === "choice") {
    return (
      answer.kind === "choice" &&
      check.options.some((option) => option.id === answer.optionId && option.isCorrect)
    );
  }

  if (content.template === "scene") {
    return answer.kind === "scene" && Boolean(sceneResult(content.fields, answer)?.isCorrect);
  }

  const template = getActivityTemplate(content.template);

  if (check.kind === "numeric") {
    const value = numericSubmission(content, answer);

    if (value === null) {
      return false;
    }

    return (
      withinTolerance({ expected: check.answer, tolerance: check.tolerance, value }) ||
      (answer.kind === "numeric" && isRoundedAnswer({ expected: check.answer, value }))
    );
  }

  if (check.kind === "explore") {
    return false;
  }

  if (content.template === "matchPairs" && answer.kind === "links") {
    return matchActivityCredit(content, answer) !== null;
  }

  const expected = template?.computeExpected(content.fields, answer) ?? null;

  const ordered = content.template === "keyboardFretboard" && isKeyboardMelody(content.fields);

  return expected !== null && matchesExpectedAnswer(expected, answer, ordered);
}

/** A `numeric` answer as every app writes it; `places` is null for a whole-number answer, which needs no rounding. */
export type ActivityRoundedAnswer = { places: number | null; value: number };

/**
 * The coarsest rounding the check accepts: the places its hint names, used by every number written
 * for the answer.
 */
export function getActivityRoundedAnswer(
  content: ActivityStepContent,
): ActivityRoundedAnswer | null {
  const { check } = content;

  if (check.kind !== "numeric") {
    return null;
  }

  if (content.practice && getActivityTemplate(content.template)?.controls) {
    return { places: controlPlaces(content), value: check.answer };
  }

  if (Number.isInteger(check.answer)) {
    return { places: null, value: check.answer };
  }

  const exactPlaces = countDecimalPlaces(check.answer);

  for (let places = 0; places < exactPlaces; places += 1) {
    const value = roundToPlaces(check.answer, places);

    if (checkActivityAnswer(content, { kind: "numeric", value })) {
      return { places, value };
    }
  }

  return { places: exactPlaces, value: check.answer };
}

/** What an app needs to grade and write a numeric answer as core does. */
export function getActivityAnswerRules(content: ActivityStepContent): {
  /** Installed apps read it; no activity widens its check's own tolerance. */
  minTolerance: null;
  offersSolution: boolean;
  roundedAnswer: ActivityRoundedAnswer | null;
} {
  return {
    minTolerance: null,
    offersSolution: offersSolution(content),
    roundedAnswer: getActivityRoundedAnswer(content),
  };
}

/** Decimal places for a checked learner's number: the hint's when the rounded number keeps its grade, else the fewest from its exact digits that do, so the shown number never reads as the other verdict. */
export function getCheckedAnswerDigits({
  content,
  isCorrect,
  value,
}: {
  content: ActivityStepContent;
  isCorrect: boolean;
  value: number;
}): number {
  const { check } = content;
  const ownDigits = countDecimalPlaces(value);

  if (check.kind !== "numeric") {
    return ownDigits;
  }

  if (content.practice && getActivityTemplate(content.template)?.controls) {
    return controlPlaces(content) ?? ownDigits;
  }

  const keepsGrade = (places: number) =>
    checkActivityAnswer(content, { kind: "numeric", value: roundToPlaces(value, places) }) ===
    isCorrect;

  const hint = getActivityRoundedAnswer(content)?.places ?? null;

  if (hint !== null && keepsGrade(hint)) {
    return hint;
  }

  const from = exactFractionDigitsFor({
    expected: check.answer,
    tolerance: check.tolerance,
    value,
  });

  const candidates = Array.from(
    { length: Math.max(0, ownDigits - from) },
    (_, index) => from + index,
  );

  return candidates.find((places) => keepsGrade(places)) ?? Math.max(from, ownDigits);
}
