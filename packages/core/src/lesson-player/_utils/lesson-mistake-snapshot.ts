import { type CourseLevel, type StepKind } from "@zoonk/db";
import { type RecordedMistakeSnapshot } from "../../mistakes/mistake-snapshot";
import { type LessonStepAnswer } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type LessonAnswerVerdict } from "./grade-lesson-answer";
import { getMistakeCorrectAnswer } from "./mistake-correct-answer";
import { getStepQuestion } from "./step-question";

/** A spoken screen's fallbacks train what the learner did: typing is writing, listening is listening. */
const SPOKEN_FALLBACK_KINDS: Partial<Record<LessonStepAnswer["kind"], StepKind>> = {
  listening: "listening",
  spokenAnswer: "typedAnswer",
};

export function getAnsweredKind({
  answer,
  kind,
}: {
  answer: LessonStepAnswer;
  kind: StepKind;
}): StepKind {
  return kind === "spokenAnswer" ? (SPOKEN_FALLBACK_KINDS[answer.kind] ?? kind) : kind;
}

/** The notebook keeps one screen without its lesson's drawing, so a drawn board is asked in words. */
function withoutDrawing(step: PlayableLibraryStep): PlayableLibraryStep {
  if (step.kind !== "activity" || step.content.template !== "categorize") {
    return step;
  }

  const { drawn: _drawn, ...fields } = step.content.fields;
  return { ...step, content: { ...step.content, fields } };
}

/** Null for a screen that asks no question, which never becomes a mistake. */
export function lessonMistakeSnapshot({
  answeredKind,
  lesson,
  step,
  verdict,
}: {
  answeredKind: StepKind;
  lesson: { id: string; language: string; level: CourseLevel; targetLanguage: string | null };
  step: PlayableLibraryStep;
  verdict: LessonAnswerVerdict;
}): (RecordedMistakeSnapshot & { question: string }) | null {
  const question = getStepQuestion(step);

  if (!question) {
    return null;
  }

  return {
    answer: verdict.answerText,
    correctAnswer: getMistakeCorrectAnswer({
      kind: answeredKind,
      targetLanguage: lesson.targetLanguage,
      verdict,
    }),
    explanation: verdict.feedback,
    format: answeredKind,
    question,
    replay: {
      kind: "lesson",
      lesson: {
        language: lesson.language,
        lessonId: lesson.id,
        level: lesson.level,
        step: withoutDrawing(step),
        targetLanguage: lesson.targetLanguage,
      },
    },
  };
}
