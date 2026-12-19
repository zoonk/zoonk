import { type LessonQuestionResource } from "@zoonk/core/lesson-questions/contract";
import { describe, expect, it } from "vitest";
import { isLessonQuestionAnswerInProgress } from "./lesson-question-status";

function questionResource(status: LessonQuestionResource["status"]): LessonQuestionResource {
  return {
    answer: null,
    context: { kind: "lesson" },
    createdAt: "2026-08-21T12:00:00.000Z",
    figure: null,
    id: "0198ca70-9c50-7000-8000-000000000001",
    planChange: null,
    question: "How does this work?",
    status,
    teachingChange: null,
    toolOffer: null,
    updatedAt: "2026-08-21T12:00:00.000Z",
  };
}

describe("lesson question status", () => {
  it.each(["failed", "completed"] as const)("allows a new question after a %s answer", (status) => {
    expect(isLessonQuestionAnswerInProgress(questionResource(status))).toBe(false);
  });

  it.each(["pending", "running"] as const)("treats %s answers as in progress", (status) => {
    const question = questionResource(status);

    expect(isLessonQuestionAnswerInProgress(question)).toBe(true);
  });
});
