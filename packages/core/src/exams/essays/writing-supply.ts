import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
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

export type WritingRequest = {
  count: number;
  skillId?: string;
  taskKey: string;
  unit: "answer" | "drill";
};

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
      .filter(
        ({ id, writing }) =>
          !used.has(id) &&
          writing.taskKey === request.taskKey &&
          writing.unit === request.unit &&
          (request.unit === "answer" ||
            (writing.assessedSkillIds.length === 1 &&
              writing.assessedSkillIds[0] === request.skillId)),
      )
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
    const stored = await tx.goal.findFirst({
      select: { examBlueprint: true, language: true, plan: { select: { settings: true } } },
      where: { id: goalId, kind: "exam", userId },
    });

    return stored && toLearnerExamGoal(stored, tx);
  }

  if (!goal.examBlueprintId || goal.kind !== "exam" || goal.userId !== userId) {
    return null;
  }

  const examBlueprint =
    goal.examBlueprint === undefined
      ? await loadLearnerBlueprint(
          { examBlueprintId: goal.examBlueprintId, language: goal.language },
          tx,
        )
      : goal.examBlueprint;

  const plan = await tx.plan.findUnique({ select: { settings: true }, where: { goalId: goal.id } });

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

  if (tasks.size === 0) {
    return [];
  }

  const items = await tx.item.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: { content: true, format: true, id: true },
    where: {
      OR: requests?.map(({ taskKey, unit }) => ({
        AND: [
          { content: { equals: taskKey, path: ["writing", "taskKey"] } },
          { content: { equals: unit, path: ["writing", "unit"] } },
        ],
      })),
      attempts: { none: { userId } },
      examBlueprintId: blueprint.id,
      field: null,
      format: "essay",
      language: goal.language,
      retiredAt: null,
      setId: null,
      skill: { ownerId: blueprint.ownerId, visibility: blueprint.visibility },
    },
  });

  const exposures = await tx.writingAdmission.findMany({
    select: { itemIds: true },
    where: { itemIds: { hasSome: items.map(({ id }) => id) }, userId },
  });

  const used = new Set(exposures.flatMap(({ itemIds }) => itemIds));

  return items.flatMap((item) => {
    const writing = readEssayContent(item)?.writing;
    const own = writing && tasks.get(writing.taskKey);

    return writing &&
      own?.scope.available &&
      !used.has(item.id) &&
      matchesWritingTaskBasis({ prompt: writing, task: own.task }) &&
      isSameWritingScope({ choices: own.scope.choices, prompt: writing })
      ? [{ id: item.id, writing }]
      : [];
  });
}
