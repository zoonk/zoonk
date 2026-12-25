import { randomUUID } from "node:crypto";
import { claimLessonQuestionAnswer } from "../answer-lifecycle";
import { type LessonQuestionContextInput, type TutorTarget } from "../contract";
import { createLessonQuestion } from "../create-lesson-question";

export async function askQuestion({
  context,
  question = "Can you summarize this?",
  target,
}: {
  context: LessonQuestionContextInput;
  question?: string;
  target: TutorTarget;
}) {
  const created = await createLessonQuestion({
    input: { context, question, requestId: randomUUID() },
    target,
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, received ${created.status}`);
  }

  return created.question;
}

export function askLesson({
  lessonId,
  ...asked
}: Omit<Parameters<typeof askQuestion>[0], "target"> & { lessonId: string }) {
  return askQuestion({ ...asked, target: { kind: "lesson", lessonId } });
}

/** Leaves the question's answer claimed, as while the tutor writes it. */
export async function claimAnswer(questionId: string) {
  const claimed = await claimLessonQuestionAnswer({ questionId });

  if (claimed.status !== "ready") {
    throw new Error(`Expected a claimed answer, received ${claimed.status}`);
  }

  return claimed.claim;
}
