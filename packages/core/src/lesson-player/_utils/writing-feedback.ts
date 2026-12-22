import "server-only";
import { type ActivityReadings } from "../../library/activities/activity-readings";
import { type ActivityContentFor } from "../../library/activities/activity-templates";
import { findTaught } from "../../library/activities/find-taught";
import { type PlayableLibraryStep } from "../playable-lesson";
import { type LessonAnswerVerdict } from "./grade-lesson-answer";
import { type PracticeAnswer } from "./practice-answers";
import { practiceFeedback } from "./practice-feedback";

type Writing = Extract<ActivityReadings, { kind: "shortWriting" }>;

type Input = {
  attemptId: string;
  content: ActivityContentFor<"shortWriting">;
  language: string;
  readings: Writing;
  row: Parameters<typeof findTaught>[0];
  userId: string;
};

async function assess({ content, language, readings, row, userId }: Input) {
  if (content.check.kind !== "explore") {
    return null;
  }

  const { giveWritingFeedback } = await import("@zoonk/ai/tasks/grading/writing-feedback");
  const { parts, situation } = content.fields;
  const taught = await findTaught(row);

  const { data } = await giveWritingFeedback({
    analytics: { contentScope: "personal", distinctId: userId },
    language,
    lesson: [...taught, content.check.explanation],
    parts: parts.map(({ label, original, sample }, index) => ({
      label,
      original,
      sample,
      text: readings.parts[index]?.text ?? "",
    })),
    prompt: content.prompt,
    situation,
  });

  return data;
}

export function writingGrade({
  step,
  verdict,
  completed,
  ...input
}: Pick<Input, "attemptId" | "language" | "row" | "userId"> & {
  step: PlayableLibraryStep;
  verdict: LessonAnswerVerdict | null;
  completed?: PracticeAnswer;
}) {
  if (
    verdict?.readings?.kind !== "shortWriting" ||
    step.kind !== "activity" ||
    step.content.template !== "shortWriting"
  ) {
    return null;
  }

  const { content } = step;
  const { readings } = verdict;

  return async () => {
    const feedback = completed
      ? completed.writingFeedback
      : await practiceFeedback({
          attemptId: input.attemptId,
          kind: "short-writing",
          lessonId: input.row.lessonId,
          request: () => assess({ ...input, content, readings }),
        });

    return withWritingFeedback(verdict, feedback);
  };
}

export function withWritingFeedback(
  verdict: LessonAnswerVerdict,
  feedback: Writing["feedback"] | null,
) {
  return feedback &&
    (verdict.readings?.kind === "shortWriting" || verdict.readings?.kind === "speak")
    ? { ...verdict, readings: { ...verdict.readings, feedback } }
    : verdict;
}
