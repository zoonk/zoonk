import { type ActivityAnswer } from "../../library/activities/activity-answer-schema";
import { getActivityExpected } from "../../library/activities/activity-expected";
import { type ActivityExpected } from "../../library/activities/activity-expected-answer";
import { getActivityTemplate, offersSolution } from "../../library/activities/activity-templates";
import { firstTableCorrection } from "../../library/activities/templates/fill-table";
import { type LessonStepAnswer } from "../contract";
import { type GradedStepAnswer } from "../grade-step-answer";
import { type PlayableTeachingStepOf } from "../playable-lesson";
import { setupReadings } from "./setup-readings";

export function interactionFeedback(
  content: PlayableTeachingStepOf<"activity">["content"],
  answer: ActivityAnswer,
  expected: ActivityExpected | null,
  language: string,
) {
  const correction =
    content.template === "fillTable" &&
    answer.kind === "assignment" &&
    expected?.kind === "interaction" &&
    expected.answer.kind === "assignment"
      ? firstTableCorrection(content.fields, language, answer.pairs, expected.answer.pairs)
      : null;

  const explanation = content.check.kind === "interaction" ? content.check.explanation : null;
  return correction ? `${correction}. ${explanation}` : explanation;
}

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

  if (!offersSolution(step.content) || !expected) {
    return null;
  }

  const option = check.kind === "choice" ? check.options.find((item) => item.isCorrect) : null;

  return {
    answerText: null,
    ...setupReadings(step.content),
    checked: false,
    correctAnswer:
      option?.text ??
      ("solution" in fields && typeof fields.solution === "string" ? fields.solution : null),
    expected,
    feedback: check.kind === "choice" ? (option?.reason ?? null) : check.explanation,
    isCorrect: false,
  };
}
