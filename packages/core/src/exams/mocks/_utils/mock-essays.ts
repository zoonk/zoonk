import "server-only";
import { type Goal, type Item, type TransactionClient, prisma, queryRows, sql } from "@zoonk/db";
import { type EssayContent, readEssayContent } from "../../essays/_utils/essay-content";
import { readWritingPrompt, writtenAnswerSchema } from "../../essays/writing-contract";
import { deliverWritingGrade } from "../../essays/writing-guide";
import { isNumericWritingRubric } from "../../essays/writing-rubric-policy";
import { loadUnseenWritingPrompts } from "../../essays/writing-supply";
import {
  type CalibratedWritingGrade,
  getCalibratedWritingGrade,
} from "../../scoring/calibrated-written-standing";
import { type MockEssayView } from "../mock-view-contract";
import { type MockEssayCandidate } from "../written-parts";
import { readMockEssayText } from "./mock-answers";
import { getEssayItemIds } from "./mock-sections";
import { type MockSitting } from "./owned-mock";

export async function loadMockEssays({
  client = prisma,
  goal,
  userId,
}: {
  client?: TransactionClient;
  goal: Pick<Goal, "examBlueprintId" | "id">;
  userId: string;
}): Promise<MockEssayCandidate[]> {
  if (!goal.examBlueprintId) {
    return [];
  }

  const bank = await loadUnseenWritingPrompts({ goalId: goal.id, tx: client, userId });

  return bank.map(({ id, writing }) => ({ itemId: id, taskKey: writing.taskKey }));
}

export type MockEssayItem = { content: EssayContent; item: Item };

export async function loadMockEssayItems(
  itemIds: readonly string[],
): Promise<Map<string, MockEssayItem>> {
  if (itemIds.length === 0) {
    return new Map();
  }

  const items = await prisma.orm.public.Item.where((row) => row.id.in([...itemIds])).all();

  return new Map(
    items.flatMap((item) => {
      const content = readEssayContent(item);
      return content ? [[item.id, { content, item }] as const] : [];
    }),
  );
}

export async function loadMockEssayViews({
  areas,
  mock,
}: {
  areas: Map<string, string>;
  mock: MockSitting;
}): Promise<{
  grades: ReadonlyMap<string, CalibratedWritingGrade>;
  numericBlankItems: ReadonlySet<string>;
  views: MockEssayView[];
}> {
  const itemIds = getEssayItemIds(mock.conditions);

  if (itemIds.length === 0) {
    return { grades: new Map(), numericBlankItems: new Set(), views: [] };
  }

  const [grading, attempts, items] = await Promise.all([
    prisma.orm.public.FollowUp.where({
      key: mock.id,
      kind: "gradeMockEssays",
      userId: mock.userId,
    }).first(),
    queryRows(
      sql`
      SELECT answer FROM attempts
      WHERE mock_exam_id = ${mock.id}::uuid AND user_id = ${mock.userId}::uuid
        AND answer ->> 'itemId' = ANY(${itemIds}::text[])
    `,
      { answer: "pg/jsonb@1" },
    ),
    loadMockEssayItems(itemIds),
  ]);

  const graded = new Map(
    attempts.flatMap(({ answer }) => {
      const saved = writtenAnswerSchema.safeParse(answer).data;
      return saved?.mockPrompt ? [[saved.itemId, saved] as const] : [];
    }),
  );

  const numericBlankItems = new Set<string>();
  const grades = new Map<string, CalibratedWritingGrade>();

  const views = itemIds.flatMap((itemId): MockEssayView[] => {
    const draft = mock.answers.find((answer) => answer.itemId === itemId);
    const saved = graded.get(itemId);

    if (saved?.mockPrompt) {
      const grade = getCalibratedWritingGrade({
        basis: saved.writing,
        grade: saved.grade,
        observed: saved.grader,
      });

      if (grade) {
        grades.set(itemId, grade);
      }

      return [
        {
          ...saved.mockPrompt,
          grade: deliverWritingGrade({ ...saved, previous: null }),
          itemId,
          status: "graded",
          text: saved.text,
          unsure: draft?.flagged ?? false,
          writing: readWritingPrompt(saved.writing),
        },
      ];
    }

    const essay = items.get(itemId);

    if (!essay) {
      return [];
    }

    const text = readMockEssayText(draft?.answer);
    const basis = essay.content.writing;
    const writing = readWritingPrompt(basis);

    if (!text && isNumericWritingRubric(basis)) {
      numericBlankItems.add(itemId);
    }

    return [
      {
        area: areas.get(essay.item.skillId) ?? null,
        context: essay.content.context,
        grade: null,
        ...(text && grading && { grading: true }),
        itemId,
        question: essay.content.question,
        status: text ? "pending" : "blank",
        text,
        unsure: draft?.flagged ?? false,
        writing,
      },
    ];
  });

  return { grades, numericBlankItems, views };
}
