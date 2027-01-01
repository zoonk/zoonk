import "server-only";
import { type Goal, type TransactionClient, asc, desc, jsonAt, sameAs } from "@zoonk/db";
import { WITH_EXAM } from "../../library/exams/exam-reading";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamContent,
  toLearnerExamGoal,
} from "../../library/exams/words/learner-exam";
import { readExamPicks } from "../choices/exam-choices";
import { readEssayContent } from "./_utils/essay-content";
import { listPracticeWritingTasks } from "./_utils/practice-writing-tasks";
import { getWritingScope, isSameWritingScope } from "./_utils/writing-scope";
import { matchesWritingTaskBasis } from "./_utils/writing-task-basis";
import { hasSameLength } from "./writing-length";

export type WritingRequest = { count: number; taskKey: string };

export async function findWritingPrompts({
  goal: ownedGoal,
  goalId,
  requests,
  tx,
  userId,
}: {
  goal?: WritingGoal;
  goalId: string;
  requests: WritingRequest[];
  tx: TransactionClient;
  userId: string;
}): Promise<
  { itemIds: string[]; status: "ready" } | { requests: WritingRequest[]; status: "missing" }
> {
  const bank = await loadUnseenWritingPrompts({ goal: ownedGoal, goalId, requests, tx, userId });
  const used = new Set<string>();
  const missing: WritingRequest[] = [];
  const itemIds: string[] = [];

  for (const request of requests) {
    const matches = bank
      .filter(({ id, writing }) => !used.has(id) && writing.taskKey === request.taskKey)
      .slice(0, request.count);

    for (const { id } of matches) {
      used.add(id);
      itemIds.push(id);
    }

    if (matches.length < request.count) {
      missing.push({ ...request, count: request.count - matches.length });
    }
  }

  return missing.length > 0
    ? { requests: missing, status: "missing" }
    : { itemIds, status: "ready" };
}

type WritingGoal = Pick<Goal, "examBlueprintId" | "id" | "kind" | "language" | "userId"> & {
  examBlueprint?: LearnerExamBlueprint | null;
};

async function loadWritingContext({
  goal,
  goalId,
  tx,
  userId,
}: {
  goal?: WritingGoal;
  goalId: string;
  tx: TransactionClient;
  userId: string;
}) {
  if (!goal) {
    const stored = await tx.query.goals.findFirst({
      columns: { language: true },
      where: { id: goalId, kind: "exam", userId },
      with: { examBlueprint: { with: WITH_EXAM }, plan: { columns: { settings: true } } },
    });

    return stored && toLearnerExamGoal(stored, tx);
  }

  if (!goal.examBlueprintId || goal.kind !== "exam" || goal.userId !== userId) {
    return null;
  }

  const examBlueprint =
    goal.examBlueprint === undefined ? await loadLearnerBlueprint(goal, tx) : goal.examBlueprint;

  const plan = await tx.query.plans.findFirst({
    columns: { settings: true },
    where: { goalId: goal.id },
  });

  return { examBlueprint, language: goal.language, plan };
}

export async function loadUnseenWritingPrompts({
  goal: ownedGoal,
  goalId,
  requests,
  tx,
  userId,
}: {
  goal?: WritingGoal;
  goalId: string;
  requests?: readonly WritingRequest[];
  tx: TransactionClient;
  userId: string;
}) {
  const goal = await loadWritingContext({ goal: ownedGoal, goalId, tx, userId });
  const blueprint = goal?.examBlueprint;

  if (!goal || !blueprint || (blueprint.ownerId !== userId && blueprint.visibility !== "public")) {
    return [];
  }

  const { structure } = readLearnerExamContent(blueprint);
  const picks = readExamPicks(goal.plan?.settings);

  const tasks = new Map(
    listPracticeWritingTasks({ classTest: Boolean(blueprint.ownerId), structure }).map((task) => [
      task.key,
      { scope: getWritingScope({ picks, structure, task }), task },
    ]),
  );

  if (tasks.size === 0 || requests?.length === 0) {
    return [];
  }

  const items = await tx.query.items.findMany({
    columns: { content: true, format: true, id: true },
    orderBy: (row) => [desc(row.createdAt), asc(row.id)],
    where: {
      ...(requests && {
        OR: requests.map(({ taskKey }) => ({
          RAW: (row) => jsonAt(row.content, ["writing", "taskKey"]).eq(taskKey),
        })),
      }),
      NOT: { attempts: { userId } },
      examBlueprintId: blueprint.id,
      field: { isNull: true },
      format: "essay",
      language: goal.language,
      organizationId: { isNull: true },
      retiredAt: { isNull: true },
      setId: { isNull: true },
      skill: { ownerId: sameAs(blueprint.ownerId), visibility: blueprint.visibility },
    },
  });

  if (items.length === 0) {
    return [];
  }

  const exposures = await tx.query.writingAdmissions.findMany({
    columns: { itemIds: true },
    where: { itemIds: { arrayOverlaps: items.map(({ id }) => id) }, userId },
  });

  const used = new Set(exposures.flatMap(({ itemIds }) => itemIds));

  return items.flatMap((item) => {
    const writing = readEssayContent(item)?.writing;
    const own = writing && tasks.get(writing.taskKey);

    return writing &&
      own?.scope.available &&
      !used.has(item.id) &&
      matchesWritingTaskBasis({ prompt: writing, task: own.task }) &&
      hasSameLength({ prompt: writing, task: own.task }) &&
      isSameWritingScope({ choices: own.scope.choices, prompt: writing })
      ? [{ id: item.id, writing }]
      : [];
  });
}
