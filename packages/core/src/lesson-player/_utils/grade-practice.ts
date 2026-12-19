import { formatMathAnswer } from "@zoonk/utils/math-answer";
import { getActivityExpected } from "../../library/activities/activity-expected";
import { getActivityTemplate } from "../../library/activities/activity-templates";
import { type LessonStepAnswer } from "../contract";
import { type GradedStepAnswer } from "../grade-step-answer";
import { type PlayableTeachingStepOf } from "../playable-lesson";

export function gradeExploration({
  answer,
  step,
}: {
  answer: Extract<LessonStepAnswer, { kind: "activity" }>;
  step: PlayableTeachingStepOf<"activity">;
}): GradedStepAnswer | null {
  const { content } = step;
  const { check } = content;

  if (check.kind !== "explore" || !content.practice) {
    return null;
  }

  const state = getActivityTemplate(content.template)?.readAnswer(content.fields, answer.answer);

  if (!state?.valid || !state.complete) {
    return null;
  }

  return {
    answerText: state.answerText ?? null,
    checked: false,
    correctAnswer: null,
    expected: null,
    feedback: check.explanation,
    isCorrect: false,
    readings: state.readings,
  };
}

export function revealPractice(step: PlayableTeachingStepOf<"activity">): GradedStepAnswer | null {
  const { check, fields } = step.content;
  const expected = getActivityExpected(step.content);

  if (!expected) {
    return null;
  }

  const option = check.kind === "choice" ? check.options.find((item) => item.isCorrect) : null;

  return {
    answerText: null,
    checked: false,
    correctAnswer:
      option?.text ??
      ("solution" in fields && typeof fields.solution === "string" ? fields.solution : null),
    expected,
    feedback: check.kind === "choice" ? (option?.reason ?? null) : check.explanation,
    isCorrect: false,
  };
}

export function modelReading(
  { content }: PlayableTeachingStepOf<"activity">,
  answer: Extract<LessonStepAnswer, { kind: "activity" }>["answer"],
  value: number,
  language: string,
) {
  if (content.template !== "formulaModel" || content.check.kind !== "numeric") {
    return;
  }

  const { fields, check } = content;
  const entry = fields.variables.find(({ control }) => control === "answer");

  if (entry && answer.kind === "inputs") {
    const typed = answer.inputs.find(({ name }) => name === entry.name)?.value;
    const target = check.inputs?.find(({ name }) => name === entry.name)?.value;

    if (typed !== undefined && target !== undefined) {
      const write = (number: number) =>
        formatMathAnswer({ language, unit: entry.unit ?? null, value: number });

      return { answerText: write(typed), correctAnswer: typed === target ? null : write(target) };
    }
  }

  const output = fields.outputs.find(({ id }) => id === check.output) ?? fields.outputs[0];

  if (!output?.states) {
    return;
  }

  const name = (number: number) =>
    output.states?.find((state) => state.value === number)?.label ?? null;

  return { answerText: name(value), correctAnswer: name(check.answer) };
}
