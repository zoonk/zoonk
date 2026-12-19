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

  if (check.kind !== "explore" || answer.answer.kind !== "inputs" || !content.practice) {
    return null;
  }

  const inputs = Object.fromEntries(answer.answer.inputs.map(({ name, value }) => [name, value]));

  if (Object.keys(inputs).length !== answer.answer.inputs.length) {
    return null;
  }

  const state = getActivityTemplate(content.template)?.read(content.fields, inputs);

  if (!state?.valid || !state.complete) {
    return null;
  }

  return {
    answerText: null,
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
