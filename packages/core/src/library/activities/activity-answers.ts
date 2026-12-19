import {
  exactFractionDigitsFor,
  formatLocalizedNumber,
  fractionDigitsFor,
  parseLocalizedNumber,
} from "@zoonk/utils/localized-number";
import { countDecimalPlaces, isRoundedAnswer } from "@zoonk/utils/rounded-answer";
import { type ActivityAnswer } from "./activity-answer-schema";
import { type ActivityTolerance } from "./activity-schemas";
import { type ActivityStepContent, getActivityTemplate } from "./activity-templates";
import { canSetInterval } from "./distribution-controls";
import { matchActivityCredit } from "./match-attempts";
import { matchesExpectedAnswer } from "./templates/_utils/grade-interaction";
import { withinTolerance } from "./templates/_utils/pattern-checks";
import { onGrid } from "./templates/_utils/template-helpers";
import { onAngleGrid } from "./templates/geometry";

function controlValue(content: ActivityStepContent, inputs: Record<string, number>) {
  const { fields, template, check } = content;

  if (check.kind !== "numeric") {
    return null;
  }

  const count = Object.keys(inputs).length;
  const tool = getActivityTemplate(template);

  if (!tool) {
    return null;
  }

  if (template === "sheet") {
    const state = tool.read(fields, inputs);
    return state ? (Object.values(inputs)[0] ?? null) : null;
  }

  if (template === "distributionExplorer") {
    return distributionValue(fields, inputs);
  }

  if (
    template === "unitCircle" &&
    (count !== 1 ||
      inputs.angle === undefined ||
      !onAngleGrid(
        fields,
        check.inputs?.find((item) => item.name === "angle")?.value ?? fields.startAngle,
        inputs.angle,
      ))
  ) {
    return null;
  }

  if (
    template === "formulaModel" &&
    count !== fields.variables.length + (fields.events?.length ?? 0)
  ) {
    return null;
  }

  return tool.computeValue(fields, { inputs, output: check.output ?? null });
}

export function submittedControls(answer: ActivityAnswer | null) {
  if (answer?.kind !== "inputs") {
    return null;
  }

  const inputs = Object.fromEntries(answer.inputs.map(({ name, value }) => [name, value]));
  return Object.keys(inputs).length === answer.inputs.length ? inputs : null;
}

/** Control-driven practices submit positions, never a claimed output. */
export function numericSubmission(
  content: ActivityStepContent,
  answer: ActivityAnswer,
): number | null {
  const { check, fields, template } = content;

  if (check.kind !== "numeric") {
    return null;
  }

  if (
    content.practice &&
    (template === "formulaModel" ||
      template === "unitCircle" ||
      template === "distributionExplorer" ||
      template === "sheet")
  ) {
    const inputs = submittedControls(answer);
    return inputs ? controlValue(content, inputs) : null;
  }

  if (answer.kind !== "numeric") {
    return null;
  }

  if (content.practice && template === "numberLine" && !onGrid(fields, answer.value)) {
    return null;
  }

  return answer.value;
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

  const template = getActivityTemplate(content.template);

  if (check.kind === "numeric") {
    const value = numericSubmission(content, answer);

    if (value === null) {
      return false;
    }

    if (content.template === "sheet") {
      return value === check.answer;
    }

    const tolerances = [check.tolerance, template?.minTolerance].filter(
      (item) => item !== undefined,
    );

    return (
      tolerances.some((tolerance) =>
        withinTolerance({ expected: check.answer, tolerance, value }),
      ) ||
      (answer.kind === "numeric" && isRoundedAnswer({ expected: check.answer, value }))
    );
  }

  if (check.kind === "explore") {
    return false;
  }

  if (content.template === "matchPairs" && answer.kind === "links") {
    return matchActivityCredit(content, answer) !== null;
  }

  const expected = template?.computeExpected(content.fields) ?? null;

  return expected !== null && matchesExpectedAnswer(expected, answer);
}

/** A `numeric` answer as every app writes it; `places` is null for a whole-number answer, which needs no rounding. */
export type ActivityRoundedAnswer = { places: number | null; value: number };

/** Rounds half away from zero, as the apps' number formatting does. */
function roundToPlaces(value: number, places: number): number {
  const locale = "en";

  const text = formatLocalizedNumber({
    grouping: false,
    locale,
    maximumFractionDigits: places,
    value,
  });

  return parseLocalizedNumber({ locale, text }) ?? value;
}

/**
 * The coarsest rounding the check accepts: the places its hint names, used by every number written
 * for the answer. A guess placed on a scale (a template with a `minTolerance`) is never typed and
 * its check takes any place near the value, so its answer is written as its picture writes the real
 * value: 11.6 days, not the 12 a guess may land on.
 */
export function getActivityRoundedAnswer(
  content: ActivityStepContent,
): ActivityRoundedAnswer | null {
  const { check } = content;

  if (check.kind !== "numeric") {
    return null;
  }

  if (Number.isInteger(check.answer)) {
    return { places: null, value: check.answer };
  }

  const exactPlaces = countDecimalPlaces(check.answer);

  if (getActivityTemplate(content.template)?.minTolerance) {
    const places = Math.min(exactPlaces, fractionDigitsFor(check.answer));
    return { places, value: roundToPlaces(check.answer, places) };
  }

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
  minTolerance: ActivityTolerance | null;
  roundedAnswer: ActivityRoundedAnswer | null;
} {
  return {
    minTolerance: getActivityTemplate(content.template)?.minTolerance ?? null,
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

function distributionValue(
  fields: Extract<ActivityStepContent, { template: "distributionExplorer" }>["fields"],
  inputs: Record<string, number>,
) {
  const tool = getActivityTemplate("distributionExplorer");
  const count = Object.keys(inputs).length;
  const { from, to } = inputs;

  if (
    count !== 2 ||
    from === undefined ||
    to === undefined ||
    !canSetInterval(fields, { from, to })
  ) {
    return null;
  }

  return (
    tool?.computeValue({ ...fields, target: { from, to } }, { inputs: {}, output: null }) ?? null
  );
}
