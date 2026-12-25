import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { mockMistakeWhere } from "./mock-practice";
import { type findPracticeBlock } from "./practice-block";
import { readPracticeMistakeId } from "./practice-claim";
import { type loadPracticeAnswers } from "./practice-runs";
import { visibleMistakeWhere } from "./visible-mistake";

export async function answersMatchScope({
  answers,
  block,
  mockId,
  userId,
}: {
  answers: NonNullable<Awaited<ReturnType<typeof loadPracticeAnswers>>>;
  block: Awaited<ReturnType<typeof findPracticeBlock>>;
  mockId?: string;
  userId: string;
}) {
  const answerMistakes = new Set(answers.map(({ answer }) => readPracticeMistakeId(answer) ?? ""));

  if (
    block &&
    answers.some(({ answer }) => !isJsonObject(answer) || answer.practiceBlockId !== block.block.id)
  ) {
    return false;
  }

  if (mockId) {
    const matches = await db.$count(
      tables.mistakes,
      matching.mistakes({
        ...visibleMistakeWhere,
        ...(await mockMistakeWhere({ mockId, userId })),
        id: { in: [...answerMistakes] },
      }),
    );

    return matches === answerMistakes.size;
  }

  return true;
}
