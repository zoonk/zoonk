import { type ActivityAnswer } from "../../library/activities/activity-answer-schema";
import { submittedControls } from "../../library/activities/activity-answers";
import { getActivityExpected } from "../../library/activities/activity-expected";
import {
  type ActivityStepContent,
  getActivityTemplate,
} from "../../library/activities/activity-templates";
import { readWriting } from "../../library/activities/templates/short-writing";
import { type LessonStepAnswer } from "../contract";
import { type GradedStepAnswer } from "../grade-step-answer";
import { type PlayableTeachingStepOf } from "../playable-lesson";

function readExploration(content: ActivityStepContent, answer: ActivityAnswer) {
  if (content.template === "shortWriting") {
    return readWriting(content.fields, answer);
  }

  const inputs = submittedControls(answer);
  return inputs ? getActivityTemplate(content.template)?.read(content.fields, inputs) : null;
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

  const state = readExploration(content, answer.answer);

  if (!state?.valid || !state.complete) {
    return null;
  }

  return {
    answerText:
      state.readings.kind === "shortWriting"
        ? state.readings.parts.map(({ text }) => text).join("\n")
        : null,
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
