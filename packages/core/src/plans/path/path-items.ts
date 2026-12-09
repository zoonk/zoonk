import "server-only";
import { type PlanItem, type TransactionClient, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import { readOwnedGoal } from "../../learner/facts/owned-goal";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type SavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { type PlanContext, loadPlanContext } from "../_utils/plan-context";
import { readUnitCallFact } from "../_utils/unit-call-fact";
import { type BuiltPathItem } from "./build-path";
import { computePath, hasSavedPath } from "./compute-path";
import { type PathItem, type PathItemKind, getItemKey } from "./path-item";

export { type PathItem } from "./path-item";

type SavedItem = Pick<
  PlanItem,
  | "chapterId"
  | "facts"
  | "id"
  | "kind"
  | "lessonId"
  | "lessons"
  | "phase"
  | "skillId"
  | "status"
  | "titleSnapshot"
>;

/** Mocks, reviews and weekly challenges were placed on days, so a saved one isn't on the path. */
function getPathKind({ facts, kind }: Pick<SavedItem, "facts" | "kind">): PathItemKind | null {
  if (kind === "mock" || kind === "review") {
    return null;
  }

  return kind === "checkpoint" && !readUnitCallFact(facts) ? null : kind;
}

/**
 * A lesson left out for time was saved as `skipped`, as one withdrawn for its quality is, so only
 * the withdrawn lesson stays out of what's left to study.
 */
function getPathStatus({
  item,
  withdrawnLessonIds,
}: {
  item: SavedItem;
  withdrawnLessonIds: ReadonlySet<string>;
}): PathItem["status"] {
  const isLesson = item.kind === "lesson" || item.kind === "chapter";
  const isWithdrawn = item.lessonId !== null && withdrawnLessonIds.has(item.lessonId);

  return item.status === "skipped" && isLesson && !isWithdrawn ? "todo" : item.status;
}

function toPathItems({
  items,
  withdrawnLessonIds,
}: {
  items: readonly SavedItem[];
  withdrawnLessonIds: ReadonlySet<string>;
}): PathItem[] {
  return items.flatMap((item) => {
    const kind = getPathKind(item);

    if (!kind) {
      return [];
    }

    const { chapterId, id, lessonId, lessons, phase, skillId, titleSnapshot: title } = item;
    const status = getPathStatus({ item, withdrawnLessonIds });
    const identity = { chapterId, id, kind, lessonId, phase, skillId };

    return [{ ...identity, key: getItemKey(identity), lessons, status, title }];
  });
}

async function loadWithdrawnLessonIds({
  client,
  items,
}: {
  client: Pick<TransactionClient, "lesson">;
  items: readonly SavedItem[];
}): Promise<ReadonlySet<string>> {
  const skipped = items.flatMap(({ lessonId, status }) =>
    status === "skipped" && lessonId ? [lessonId] : [],
  );

  const withdrawn =
    skipped.length > 0
      ? await client.lesson.findMany({
          select: { id: true },
          where: { id: { in: skipped }, setAsideAt: { not: null } },
        })
      : [];

  return new Set(withdrawn.map((lesson) => lesson.id));
}

function loadSavedPath(client: TransactionClient, goalId: string) {
  return client.plan.findUnique({
    include: {
      items: {
        omit: { createdAt: true, planId: true, updatedAt: true },
        orderBy: { position: "asc" },
      },
    },
    where: { goalId },
  });
}

async function savedPathItems(plan: SavedPlan, client: TransactionClient) {
  return toPathItems({
    items: plan.items,
    withdrawnLessonIds: await loadWithdrawnLessonIds({ client, items: plan.items }),
  });
}

async function projectPath({
  client,
  goal,
  now,
  saved,
}: {
  client: TransactionClient;
  goal: Parameters<typeof loadPlanContext>[0]["goal"] | null;
  now: Date;
  saved: SavedPlan;
}): Promise<PathItem[] | null> {
  const context = goal ? await loadPlanContext({ goal, now, saved }) : null;

  if (!context || (context.goal.kind !== "explain" && context.state.graph.skills.length === 0)) {
    return context ? [] : null;
  }

  const { built } = await computePath({ client, context, now, wording: "read" });

  return built.items.map(({ completedAt: _completedAt, facts: _facts, ...item }) => item);
}

export async function loadPlanPathData({ context, now }: { context: PlanContext; now: Date }) {
  if (!hasSavedPath(context.plan.inputsKey)) {
    if (context.goal.kind !== "explain" && context.state.graph.skills.length === 0) {
      return { bases: [], graph: context.state.graph, items: [], phases: context.phases };
    }

    const { bases, built } = await computePath({ context, now, wording: "read" });

    return { bases, graph: built.graph, items: built.items, phases: built.phases };
  }

  const source = context.items.map((item) => ({
    ...item,
    facts: item.facts ?? null,
    lessons: item.lessons ?? null,
  }));

  const withdrawn = await loadWithdrawnLessonIds({ client: prisma, items: source });
  const byId = new Map(source.map((item) => [item.id, item]));

  const items: BuiltPathItem[] = toPathItems({ items: source, withdrawnLessonIds: withdrawn }).map(
    (item) => ({
      ...item,
      completedAt: byId.get(item.id ?? "")?.completedAt ?? null,
      facts: byId.get(item.id ?? "")?.facts ?? null,
    }),
  );

  return { graph: context.state.graph, items, phases: context.phases };
}

/** A goal's path in order, read fresh for writes and workflow steps; null without a plan. */
export async function loadPathItems({
  client = prisma,
  goalId,
}: {
  client?: TransactionClient;
  goalId: string;
}): Promise<PathItem[] | null> {
  const plan = await loadSavedPath(client, goalId);

  if (!plan) {
    return null;
  }

  if (hasSavedPath(plan.inputsKey)) {
    return savedPathItems(plan, client);
  }

  const goal = await client.goal.findUnique({ where: { id: goalId } });

  return projectPath({ client, goal, now: new Date(), saved: plan });
}

/** The GET read of the path, after ownership is authorized. */
export async function readPathItems(userId: string, goalId: string): Promise<PathItem[] | null> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const plan = await readSavedPlan(userId, goalId);

  if (!plan) {
    return null;
  }

  if (hasSavedPath(plan.inputsKey)) {
    return savedPathItems(plan, prisma);
  }

  const [goal, now] = await Promise.all([readOwnedGoal(userId, goalId), getRequestInstant()]);

  return projectPath({ client: prisma, goal, now, saved: plan });
}
