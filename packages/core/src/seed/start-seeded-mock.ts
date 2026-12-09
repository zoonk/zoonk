import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { showMockChoice } from "../exams/mocks/_utils/mock-items";
import { getAskedItemIds } from "../exams/mocks/_utils/mock-sections";
import { findScheduledMock } from "../exams/mocks/_utils/owned-mock";
import { recordFollowUps } from "../follow-ups/owe-follow-ups";
import { parseChoiceItem } from "../learner/_utils/choice-items";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { parsePlanGraph } from "../plans/planner/plan-state";
import { captureSessionSnapshot } from "../sessions/_utils/capture-snapshot";
import {
  StudyBlockStartUnchangedError,
  startBlockInTransaction,
} from "../sessions/_utils/start-block-transaction";
import { findStudySessionFor } from "../sessions/_utils/study-session-access";
import { readBlockPayload } from "../sessions/block-payload";
import { SEEDED_MOCK_RUN_ID } from "./persona-run-id";

/** Call before today is planned, so the day core plans is that mock's day. */
export async function scheduleSeededMock({
  goalId,
  localDate,
}: {
  goalId: string;
  localDate: Date;
}): Promise<void> {
  const next = await prisma.planItem.findFirst({
    orderBy: { scheduledFor: "asc" },
    where: { kind: "mock", plan: { goalId }, scheduledFor: { gte: localDate }, status: "todo" },
  });

  if (!next) {
    throw new Error("A mock state needs an exam plan with a mock ahead. Try Ana.");
  }

  await prisma.planItem.update({ data: { scheduledFor: localDate }, where: { id: next.id } });
}

/** Each area gets the whole paper's count: how a paper splits across areas is decided at its start. */
export async function writeOwnQuestions({
  goal,
  perArea,
  tx,
}: {
  goal: Pick<Goal, "examBlueprintId" | "id" | "language">;
  perArea: number;
  tx: TransactionClient;
}): Promise<string[]> {
  const plan = await tx.plan.findUniqueOrThrow({
    select: { graph: true },
    where: { goalId: goal.id },
  });

  const areaOf = new Map(
    parsePlanGraph(plan.graph).skills.map(({ area, skillId }) => [skillId, area]),
  );

  const templates = await tx.item.findMany({
    orderBy: { id: "asc" },
    where: {
      examBlueprintId: goal.examBlueprintId,
      format: "multipleChoice",
      language: goal.language,
      mockOnly: false,
      retiredAt: null,
      setId: null,
      skillId: { in: [...areaOf.keys()] },
    },
  });

  const byArea = Map.groupBy(templates, ({ skillId }) => areaOf.get(skillId) ?? null);

  const questions = [...byArea.values()].flatMap((area) =>
    Array.from({ length: perArea }, (_, index) => area[index % area.length]).flatMap((template) =>
      template && isJsonObject(template.content)
        ? [
            {
              content: template.content,
              difficulty: template.difficulty,
              discrimination: template.discrimination,
              examBlueprintId: goal.examBlueprintId,
              format: template.format,
              id: crypto.randomUUID(),
              language: goal.language,
              mockOnly: true,
              model: template.model,
              promptVersion: template.promptVersion,
              runId: SEEDED_MOCK_RUN_ID,
              skillId: template.skillId,
            },
          ]
        : [],
    ),
  );

  await tx.item.createMany({ data: questions });
  return questions.map((question) => question.id);
}

/**
 * Sits a mock from questions written for one copy alone. They're written, drawn by `start` and
 * retired in the caller's transaction, so no other learner's mock, or another test, ever sees
 * them: a retired question stays with the sitting that holds it.
 */
export async function sitOwnQuestions<Started>({
  goal,
  perArea,
  start,
  tx,
}: {
  goal: Pick<Goal, "examBlueprintId" | "id" | "language">;
  perArea: number;
  start: () => Promise<Started>;
  tx: TransactionClient;
}): Promise<Started> {
  const questions = await writeOwnQuestions({ goal, perArea, tx });
  const started = await start();

  await tx.item.deleteMany({ where: { id: { in: questions }, mockUses: { none: {} } } });
  await tx.item.updateMany({ data: { retiredAt: new Date() }, where: { id: { in: questions } } });

  return started;
}

async function findTodayMock({ goalId, userId }: { goalId: string; userId: string }) {
  const today = await prisma.studySession.findFirstOrThrow({
    orderBy: { localDate: "desc" },
    select: { id: true },
    where: { goalId, userId },
  });

  const owned = await findStudySessionFor({ sessionId: today.id, userId });
  const session = owned.status === "ready" ? owned.session : null;

  const block = session?.blocks.find(
    (candidate) => candidate.status === "pending" && readBlockPayload(candidate).checkpoint?.mock,
  );

  if (!session?.goal || !block) {
    throw new Error("Today's plan has no mock to start: mocks are for Plus. Leave out --free.");
  }

  return { block, goal: session.goal, session };
}

/**
 * Writes today's mock's questions and leaves them in the bank, so the mock is ready and its Start
 * draws them through core. Until then any learner of that exam can draw them too, so this is for a
 * development database: `pnpm dev:remove-test-learners` deletes the ones no sitting holds.
 */
export async function writeSeededMockPaper(copy: {
  goalId: string;
  userId: string;
}): Promise<string> {
  const { block, goal } = await findTodayMock(copy);
  const { checkpoint, planItemId } = readBlockPayload(block);

  if (!planItemId) {
    throw new Error("Today's mock has no plan item to open.");
  }

  await prisma.$transaction((tx) =>
    writeOwnQuestions({ goal, perArea: checkpoint?.mockQuestions ?? 0, tx }),
  );

  return planItemId;
}

/** Starts today's mock through core, from questions written for this copy alone. */
export async function startSeededMock({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<string> {
  const { block, goal, session } = await findTodayMock({ goalId, userId });
  const timeZone = getAnswerTimeZone({ goal });
  const snapshot = await captureSessionSnapshot({ goalId, now: new Date(), timeZone, userId });
  const perArea = readBlockPayload(block).checkpoint?.mockQuestions ?? 0;

  const { error } = await safeAsync(() =>
    prisma.$transaction((tx) =>
      sitOwnQuestions({
        goal,
        perArea,
        start: async () => {
          const started = await startBlockInTransaction({
            blockId: block.id,
            input: {},
            owe: recordFollowUps,
            session,
            snapshot,
            timeZone,
            tx,
            userId,
          });

          if (started.status !== "ready") {
            throw new StudyBlockStartUnchangedError(started);
          }
        },
        tx,
      }),
    ),
  );

  const refused = error instanceof StudyBlockStartUnchangedError ? error.result.status : null;

  if (refused) {
    throw new Error(`Today's mock didn't start (${refused}).`);
  }

  if (error) {
    throw error;
  }

  return block.id;
}

/**
 * Answers every multiple-choice question of the running mock right, as saved drafts. The learner
 * still hands it in, so the result is the one core's hand-in gives someone who knew it all: the
 * plan's offer to skip what they already know included.
 */
export async function answerSeededMock({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}): Promise<void> {
  const owned = await findScheduledMock({ id: blockId, userId });
  const mock = owned?.mock;

  if (mock?.status !== "active") {
    throw new Error("The seeded mock isn't running.");
  }

  const asked = getAskedItemIds(mock.conditions).map((entry) => entry.itemId);
  const items = await prisma.item.findMany({ where: { id: { in: asked } } });

  await prisma.mockExamAnswer.createMany({
    data: items.flatMap((row) => {
      const item = parseChoiceItem(row);

      if (item?.format !== "multipleChoice") {
        return [];
      }

      const shown = showMockChoice({ item, mock });
      const options = shown.format === "multipleChoice" ? shown.content.options : [];

      return [
        {
          answer: { selectedIndex: options.findIndex((option) => option.isCorrect) },
          changes: 1,
          durationMs: 30_000,
          flagged: false,
          itemId: row.id,
          mockExamId: mock.id,
          revision: crypto.randomUUID(),
        },
      ];
    }),
  });
}
