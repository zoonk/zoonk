"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { submitChapterTestOut } from "@zoonk/core/learner/test-out/submit-chapter-test-out";
import { chapterTestOutInputSchema } from "@zoonk/core/learner/test-out/test-out-contract";
import { type TestOutOutcome } from "@zoonk/learn/questions/test-out-run";

/** The same test sent again (`requestId`) gets what it recorded. */
export async function submitTestOutAction(
  { chapterId, goalId }: { chapterId: string; goalId: string },
  input: unknown,
): Promise<TestOutOutcome> {
  const parsed = chapterTestOutInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("submitTestOutAction", parsed.error);
    return null;
  }

  const result = await submitChapterTestOut({ chapterId, goalId, input: parsed.data });

  if (result.status !== "ready") {
    return null;
  }

  const { outcome } = result;

  return {
    ceremony: outcome.ceremony,
    certificates: outcome.certificates,
    changeId: outcome.changeId,
    correct: outcome.correct,
    finishedChapter: outcome.finishedChapter,
    passed: outcome.passed,
    reached: outcome.reached,
    skippedLessons: outcome.lessonsSkipped,
    total: outcome.total,
  };
}
