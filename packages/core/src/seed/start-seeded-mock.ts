import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { recordFollowUps } from "../follow-ups/owe-follow-ups";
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

/** Moves the plan's next mock to today, so the seeded day is the mock day core plans for it. */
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
    throw new Error("--state mock-in-progress needs an exam plan with a mock ahead. Try Ana.");
  }

  await prisma.planItem.update({ data: { scheduledFor: localDate }, where: { id: next.id } });
}

/** Copies of the seed's questions in the goal's language, enough in each area to fill the paper. */
async function writeOwnQuestions({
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
 * Starts today's mock through core, from questions written for this copy alone. They're written,
 * drawn and retired in the start's own transaction, so no other learner's mock, or another test,
 * ever sees them: a retired question stays with the sitting that holds it.
 */
export async function startSeededMock({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<string> {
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

  const { goal } = session;
  const timeZone = getAnswerTimeZone({ goal });
  const snapshot = await captureSessionSnapshot({ goalId, now: new Date(), timeZone, userId });
  const perArea = readBlockPayload(block).checkpoint?.mockQuestions ?? 0;

  const { error } = await safeAsync(() =>
    prisma.$transaction(async (tx) => {
      const questions = await writeOwnQuestions({ goal, perArea, tx });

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

      await tx.item.deleteMany({ where: { id: { in: questions }, mockUses: { none: {} } } });

      await tx.item.updateMany({
        data: { retiredAt: new Date() },
        where: { id: { in: questions } },
      });
    }),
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
