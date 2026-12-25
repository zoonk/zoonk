import "server-only";
import { db, sql } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { gradeTypedItemAnswer } from "../../learner/_utils/typed-grading";
import { gradeMockPaper, loadMockGrading, readMockVerdicts } from "./_utils/grade-mock";
import { readMockAnswer } from "./_utils/mock-answers";
import { loadMockItems } from "./_utils/mock-items";
import { getAskedItemIds } from "./_utils/mock-sections";
import { type MockSitting, findMockSitting } from "./_utils/owned-mock";

/** A paper whose answers in `section` can't change: it's handed in, or that section closed. */
function isFinal(mock: MockSitting, section: number): boolean {
  return mock.status === "handedIn" || (mock.status === "active" && section < mock.sectionIndex);
}

async function findGradable({ mockId, userId }: { mockId: string; userId: string }) {
  const mock = await findMockSitting(db, mockId);

  return mock?.userId === userId && (mock.status === "handedIn" || mock.status === "active")
    ? mock
    : null;
}

/**
 * Internal, for the settlement workflow: the typed answers still waiting for a model's verdict, in
 * a handed-in paper or in the sections a running one has closed.
 */
export async function listMockTypedAnswers(input: {
  mockId: string;
  userId: string;
}): Promise<string[]> {
  const mock = await findGradable(input);

  // A scored paper has every verdict it needs.
  if (!mock || mock.result) {
    return [];
  }

  const grading = await loadMockGrading(mock);
  const graded = gradeMockPaper({ grading, mock, verdicts: readMockVerdicts(mock.verdicts) });

  const sections = new Map(
    graded.questions.map((question) => [question.item.id, question.section]),
  );

  return graded.unresolved.filter((itemId) => isFinal(mock, sections.get(itemId) ?? Infinity));
}

async function loadPracticedLanguage(mock: MockSitting): Promise<string | null> {
  const goal = mock.goalId
    ? await db.query.goals.findFirst({
        columns: { targetLanguage: true },
        where: { id: mock.goalId },
      })
    : null;

  return goal?.targetLanguage ?? null;
}

/**
 * Internal, one model call for the settlement workflow: grades a handed-in typed answer outside the
 * accepted ones and keeps its verdict on the mock. A provider failure throws, so it's never scored
 * as wrong.
 */
export async function gradeMockTypedAnswer({
  itemId,
  mockId,
  userId,
}: {
  itemId: string;
  mockId: string;
  userId: string;
}): Promise<void> {
  const mock = await findGradable({ mockId, userId });
  const section = mock && getAskedItemIds(mock.conditions).find((entry) => entry.itemId === itemId);

  if (
    !mock ||
    !section ||
    !isFinal(mock, section.section) ||
    itemId in readMockVerdicts(mock.verdicts)
  ) {
    return;
  }

  const [items, practicedLanguage] = await Promise.all([
    loadMockItems([itemId], { reveal: true }),
    loadPracticedLanguage(mock),
  ]);

  const item = items.get(itemId);
  const answer = readMockAnswer(mock.answers.find((draft) => draft.itemId === itemId)?.answer);

  if (item?.format !== "typed") {
    return;
  }

  const verdict = await gradeTypedItemAnswer({
    // The same claim for a retried grade of one answer, so a retry never takes another grade.
    claimId: getHashedUuid(`mock-typed:${mockId}:${itemId}`),
    item,
    practicedLanguage,
    subject: { goalId: mock.goalId },
    text: answer && "text" in answer ? answer.text : "",
    userId,
  });

  await db.execute(sql`
    UPDATE mock_exams
    SET verdicts = coalesce(verdicts, '{}'::jsonb) || jsonb_build_object(
      ${itemId}::text,
      jsonb_build_object('credit', ${Number(verdict.isCorrect)}::int, 'isCorrect', ${verdict.isCorrect}::boolean)
    )
    WHERE id = ${mockId}::uuid AND status IN ('active', 'handedIn')
  `);
}
