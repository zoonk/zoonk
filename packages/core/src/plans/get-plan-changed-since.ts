import "server-only";
import { type Filter, type Goal, db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { followedCourseIds } from "../library/products/learner-releases";
import { isNextOutlinePending } from "../lookahead/_utils/next-outline";
import { readSkillCourses } from "../lookahead/plan-outline-needs";
import { LEARN_KINDS } from "./path/plan-item-rules";
import { parsePlanGraph } from "./path/plan-state";
import { type PlanWatch } from "./plan-changed-since-contract";

/** Lessons are written on another server, whose clock can run a little behind this one. */
const CLOCK_MARGIN_MS = 2000;

const SESSION_DAYS = 2;

export type PlanChangedSinceResult =
  | { changed: boolean; status: "ready" }
  | { status: "notFound" | "unauthorized" };

async function hasOutlineChanged({
  after,
  goal,
  watch,
}: {
  after: { gt: Date };
  goal: Pick<Goal, "id" | "primaryCourseId" | "userId">;
  watch: PlanWatch;
}): Promise<boolean> {
  const plan = await db.query.plans.findFirst({
    columns: { graph: true, lessonsAskedAt: true },
    where: { goalId: goal.id },
    with: {
      items: {
        columns: { lessonId: true, skillId: true },
        limit: watch === "today" ? 1 : 0,
        orderBy: { position: "asc" },
        where: { kind: { in: [...LEARN_KINDS] }, status: "todo" },
      },
    },
  });

  const courseIds = followedCourseIds({ goal, graph: parsePlanGraph(plan?.graph ?? null) });

  if (
    courseIds.length > 0 &&
    (await db.$count(
      tables.courses,
      matching.courses({ id: { in: [...courseIds] }, updatedAt: after }),
    ))
  ) {
    return true;
  }

  // Today polls while the next topic is being outlined. A cancelled run may leave every row untouched.
  const next = plan?.items[0];

  if (!plan || next?.lessonId !== null) {
    return false;
  }

  return !(await isNextOutlinePending({
    courses: readSkillCourses({ graph: plan.graph, primaryCourseId: goal.primaryCourseId }),
    goal,
    lessonsAskedAt: plan.lessonsAskedAt,
    skillId: next.skillId,
  }));
}

export async function getPlanChangedSince({
  goalId,
  since,
  watch,
}: {
  goalId: string;
  since: number;
  watch: PlanWatch;
}): Promise<PlanChangedSinceResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const after = { gt: new Date(since - CLOCK_MARGIN_MS) };

  if (owned.goal.updatedAt > after.gt) {
    return { changed: true, status: "ready" };
  }

  const changedLesson = { lesson: { updatedAt: after } } satisfies Filter<"planItems">;

  const [plans, outlineChanged, sessions] = await Promise.all([
    db.$count(
      tables.plans,
      matching.plans({
        OR: [{ updatedAt: after }, { items: { OR: [{ updatedAt: after }, changedLesson] } }],
        goalId,
      }),
    ),
    hasOutlineChanged({ after, goal: owned.goal, watch }),
    watch === "today"
      ? db.$count(
          tables.studySessions,
          matching.studySessions({
            OR: [{ updatedAt: after }, { blocks: { OR: [{ updatedAt: after }, changedLesson] } }],
            goalId,
            localDate: { gte: new Date(since - SESSION_DAYS * MS_PER_DAY) },
            userId: owned.userId,
          }),
        )
      : 0,
  ]);

  return { changed: outlineChanged || plans + sessions > 0, status: "ready" };
}
