"use client";

import { type LessonWritingAnswer } from "./lesson-writing-request";

/**
 * What the learner's own tap was told, carried to the lesson's page in this tab only. The address
 * carries none of it, so a reload, a shared link or a restored tab shows what the server says.
 */
const answers = new Map<string, LessonWritingAnswer>();

export function handOverLessonWriting({
  answer,
  lessonId,
}: {
  answer: LessonWritingAnswer;
  lessonId: string;
}): `/learn/${string}` {
  if (answer.status === "ready") {
    answers.delete(lessonId);
  } else {
    answers.set(lessonId, answer);
  }

  return `/learn/${lessonId}`;
}

/** Gives the answer once: a later visit without a tap has none. */
export function takeLessonWritingHandoff(lessonId: string): LessonWritingAnswer | null {
  const answer = answers.get(lessonId) ?? null;
  answers.delete(lessonId);
  return answer;
}
