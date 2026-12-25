import "server-only";
import { type MistakeCause, db } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { mockMistakeWhere } from "../../../mistakes/_utils/mock-practice";
import { visibleMistakeWhere } from "../../../mistakes/_utils/visible-mistake";
import { getPickOutcome } from "../../scoring/partial-credit";
import { type MockAnswer } from "../mock-answer-contract";
import { type MockConditions } from "../mock-contract";
import { type MockReviewEntry } from "../mock-view-contract";
import { type QuestionVerdict, readMockVerdicts } from "./grade-mock";
import { readMockAnswer } from "./mock-answers";
import { gradeMockItem } from "./mock-item-grading";
import { type MockItem, loadMockItems, toMockQuestionView } from "./mock-items";
import { getAskedItemIds, numberMockQuestions } from "./mock-sections";
import { type MockSitting } from "./owned-mock";

function toEntry({
  answer,
  area,
  conditions,
  durationMs,
  item,
  mockExamId,
  number,
  section,
  topic,
  total,
  unsure,
  verdict,
}: {
  answer: MockAnswer | null;
  area: string | null;
  conditions: MockConditions;
  durationMs: number;
  item: MockItem;
  mockExamId: string;
  number: number;
  section: number;
  topic: string | null;
  total: number;
  unsure: boolean;
  verdict: QuestionVerdict;
}): MockReviewEntry {
  const mock = { conditions, id: mockExamId };
  const grade = gradeMockItem({ answer, item, mock });

  const outcome = getPickOutcome({ answered: grade.answered, credit: verdict.credit });
  const missedOutcome = outcome === "right" ? "wrong" : outcome;
  const shown = toMockQuestionView({ item, mock });

  return {
    area,
    citation: item.citation,
    context: shown.context,
    correctAnswer: grade.snapshot.correctAnswer ?? null,
    explanation: grade.snapshot.explanation ?? null,
    format: item.format,
    image: shown.image,
    itemId: item.id,
    learnerAnswer: grade.snapshot.answer,
    number,
    options: shown.options,
    outcome: verdict.isCorrect ? "right" : missedOutcome,
    question: shown.question,
    seconds: Math.round(durationMs / MS_PER_SECOND),
    section,
    set: shown.set,
    topic,
    total,
    unsure,
    visual: shown.visual,
  };
}

async function loadTopicNames(skillIds: string[]): Promise<Map<string, string>> {
  const skills = await db.query.skills.findMany({
    columns: { id: true, name: true },
    where: { id: { in: [...new Set(skillIds)] } },
  });

  return new Map(skills.map((skill) => [skill.id, skill.name]));
}

/** Every question the learner sat, graded, in the paper's order. */
export async function loadMockReview({
  areas,
  items: known,
  mock,
  userId,
}: {
  areas: Map<string, string>;
  /** The asked items with their keys, when the caller already read them. */
  items?: ReadonlyMap<string, MockItem>;
  mock: MockSitting;
  userId: string;
}): Promise<{
  mistakes: { cause: MistakeCause | null; count: number }[];
  review: MockReviewEntry[];
}> {
  const { answers, conditions, id: mockExamId } = mock;
  const asked = getAskedItemIds(conditions);
  const draftsByItem = new Map(answers.map((answer) => [answer.itemId, answer]));
  const verdicts = readMockVerdicts(mock.verdicts);

  const items =
    known ??
    (await loadMockItems(
      asked.map((entry) => entry.itemId),
      { reveal: true },
    ));

  const bySection = Map.groupBy(asked, (entry) => entry.section);
  const topics = await loadTopicNames([...items.values()].map((item) => item.skillId));

  const review = [...bySection].flatMap(([section, entries]) => {
    const satQuestions = entries.filter(({ itemId }) => itemId in verdicts);

    return numberMockQuestions(satQuestions).flatMap(({ number, question, total }) => {
      const item = items.get(question.itemId);
      const verdict = verdicts[question.itemId];
      const draft = draftsByItem.get(question.itemId);

      if (!item || !verdict) {
        return [];
      }

      return [
        toEntry({
          answer: readMockAnswer(draft?.answer),
          area: areas.get(item.skillId) ?? null,
          conditions,
          durationMs: draft?.durationMs ?? 0,
          item,
          mockExamId,
          number,
          section,
          topic: topics.get(item.skillId) ?? null,
          total,
          unsure: draft?.flagged ?? false,
          verdict,
        }),
      ];
    });
  });

  // A mock's mistakes show once it settles; until then the notebook has none of them.
  const mistakes =
    mock.status === "finished"
      ? await db.query.mistakes.findMany({
          columns: { cause: true },
          where: {
            ...visibleMistakeWhere,
            ...(await mockMistakeWhere({ mockId: mockExamId, userId })),
          },
        })
      : [];

  const causes = [...new Set(mistakes.map((mistake) => mistake.cause))];

  return {
    mistakes: causes.map((cause) => ({
      cause,
      count: mistakes.filter((mistake) => mistake.cause === cause).length,
    })),
    review,
  };
}
