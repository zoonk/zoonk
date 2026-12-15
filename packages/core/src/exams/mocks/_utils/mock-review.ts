import "server-only";
import { type MistakeCause, prisma } from "@zoonk/db";
import { isStillAsked } from "../../../library/items/item-image";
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
  item,
  mockExamId,
  number,
  section,
  total,
  unsure,
  verdict,
}: {
  answer: MockAnswer | null;
  area: string | null;
  conditions: MockConditions;
  item: MockItem;
  mockExamId: string;
  number: number;
  section: number;
  total: number;
  unsure: boolean;
  verdict: QuestionVerdict;
}): MockReviewEntry | null {
  if (verdict.isCorrect && !unsure) {
    return null;
  }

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
    itemId: item.id,
    learnerAnswer: grade.snapshot.answer,
    number,
    outcome: verdict.isCorrect ? "right" : missedOutcome,
    question: shown.question,
    section,
    set: shown.set,
    total,
    unsure,
  };
}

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

  const review = [...bySection].flatMap(([section, entries]) => {
    const satQuestions = entries.filter(({ itemId }) => {
      const item = items.get(itemId);

      // Placement doesn't grade blanks, which still occupied a slot in the running paper.
      return (
        itemId in verdicts ||
        (conditions.purpose === "placement" && item && isStillAsked({ answered: false, item }))
      );
    });

    return numberMockQuestions(satQuestions).flatMap(({ number, question, total }) => {
      const item = items.get(question.itemId);
      const verdict = verdicts[question.itemId];
      const draft = draftsByItem.get(question.itemId);

      if (!item || !verdict) {
        return [];
      }

      const reviewed = toEntry({
        answer: readMockAnswer(draft?.answer),
        area: areas.get(item.skillId) ?? null,
        conditions,
        item,
        mockExamId,
        number,
        section,
        total,
        unsure: draft?.flagged ?? false,
        verdict,
      });

      return reviewed ? [reviewed] : [];
    });
  });

  // A mock's mistakes show once it settles; until then the notebook has none of them.
  const mistakes =
    mock.status === "finished"
      ? await prisma.mistake.findMany({
          select: { cause: true },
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
