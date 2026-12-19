import { type ActivityExpectedAnswer } from "./activity-expected-answer";
import { type ActivityCheck } from "./activity-schemas";
import { type ActivityStepContent } from "./activity-templates";
import {
  type ActivityCheckTarget,
  type ActivityIssue,
  type ActivityTemplate,
} from "./define-activity-template";
import { withinTolerance } from "./templates/_utils/pattern-checks";
import { answerCapacityIssues, issue } from "./templates/_utils/template-helpers";
import { writingIssues } from "./templates/short-writing";

const CHOICE_VALUE_TOLERANCE = 0.2;
const MIN_CHOICE_GAP = 1e-9;

export function checkTarget(
  check: Extract<ActivityCheck, { kind: "choice" | "numeric" }>,
): ActivityCheckTarget {
  return {
    inputs: Object.fromEntries((check.inputs ?? []).map((input) => [input.name, input.value])),
    output: check.output ?? null,
  };
}

function numericIssues(
  template: ActivityTemplate,
  content: ActivityStepContent,
  check: Extract<ActivityCheck, { kind: "numeric" }>,
): ActivityIssue[] {
  if (
    check.inputs &&
    new Set(check.inputs.map((input) => input.name)).size !== check.inputs.length
  ) {
    return [issue("answerMismatch", "check.inputs", "Name each control only once")];
  }

  if (
    content.template === "sheet" &&
    (check.tolerance.value !== 0 ||
      check.inputs ||
      check.output ||
      check.answer !== template.computeValue(content.fields, checkTarget(check)))
  ) {
    return [
      issue(
        "answerMismatch",
        "check",
        "Use the exact missing amount with zero tolerance and no other inputs or output.",
      ),
    ];
  }

  const computed = template.computeValue(content.fields, checkTarget(check));

  if (computed === null) {
    return [
      issue(
        "answerMismatch",
        "check",
        "Code can't compute an answer for this check's inputs and output",
      ),
    ];
  }

  return withinTolerance({ expected: check.answer, tolerance: check.tolerance, value: computed })
    ? []
    : [
        issue(
          "answerMismatch",
          "check.answer",
          `The answer ${String(check.answer)} doesn't match the computed ${String(computed)}`,
        ),
      ];
}

function choiceIssues(
  template: ActivityTemplate,
  content: ActivityStepContent,
  check: Extract<ActivityCheck, { kind: "choice" }>,
): ActivityIssue[] {
  const valued = check.options.filter((option) => option.value !== undefined);

  if (valued.length === 0) {
    return template.choicesNeedValues(content.fields)
      ? [issue("answerMismatch", "check.options", "Every option needs the value it stands for")]
      : [];
  }

  const computed = template.computeValue(content.fields, checkTarget(check));

  if (valued.length !== check.options.length || computed === null) {
    return [
      issue(
        "answerMismatch",
        "check.options",
        "Code can't verify these options: give every option a value this template computes",
      ),
    ];
  }

  const [closest, runnerUp] = check.options
    .map((option) => ({ distance: Math.abs((option.value ?? Number.NaN) - computed), option }))
    .toSorted((a, b) => a.distance - b.distance);

  const tolerance = Math.max(Math.abs(computed) * CHOICE_VALUE_TOLERANCE, MIN_CHOICE_GAP);

  const isTie =
    runnerUp !== undefined &&
    closest !== undefined &&
    runnerUp.distance - closest.distance < MIN_CHOICE_GAP;

  return closest?.option.isCorrect && closest.distance <= tolerance && !isTie
    ? []
    : [
        issue(
          "answerMismatch",
          "check.options",
          `The correct option must be the one closest to the computed ${String(computed)}`,
        ),
      ];
}

export function checkIssues(
  template: ActivityTemplate,
  content: ActivityStepContent,
): ActivityIssue[] {
  const { check } = content;

  if (content.template === "sheet" && !content.practice) {
    return [issue("invalidSchema", "practice", "A sheet needs its bridge and hints")];
  }

  if (!template.allowedChecks(content.fields).includes(check.kind)) {
    return [
      issue(
        "checkNotAllowed",
        "check.kind",
        `"${template.id}" doesn't support ${check.kind} checks here`,
      ),
    ];
  }

  if (check.kind === "numeric") {
    return numericIssues(template, content, check);
  }

  if (check.kind === "choice") {
    return choiceIssues(template, content, check);
  }

  if (check.kind === "explore") {
    if (!content.practice) {
      return [issue("invalidSchema", "practice", "An exploration needs its bridge and hints")];
    }

    return content.template === "shortWriting" ? writingIssues(content) : [];
  }

  const expected = template.computeExpected(content.fields);

  if (!expected) {
    return [
      issue("answerMismatch", "fields", "Code can't compute the answer this interaction expects"),
    ];
  }

  return sentLists(expected).flatMap((list) =>
    answerCapacityIssues({ count: list.length, path: "fields", what: "items" }),
  );
}

/** The lists a learner's answer sends back. */
function sentLists(expected: ActivityExpectedAnswer): readonly (readonly unknown[])[] {
  switch (expected.kind) {
    case "timeline":
      return [expected.targets];
    case "grid":
      return [expected.cells];
    case "links":
      return [expected.links];
    case "order":
    case "selection":
      return [expected.ids];
    case "pitchClasses":
      return [expected.pitchClasses];
    case "rhythm":
      return [expected.tapTimesMs];
    case "rows":
      return [expected.rows, ...expected.rows];
    case "assignment":
    case "curveShift":
    case "formula":
    case "molecule":
    case "output":
    case "regex":
      return [];
    default:
      return expected satisfies never;
  }
}
