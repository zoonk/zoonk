import "server-only";
import { type Goal, and, countRows, or, prisma } from "@zoonk/db";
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
  after: Date;
  goal: Pick<Goal, "id" | "primaryCourseId" | "userId">;
  watch: PlanWatch;
}): Promise<boolean> {
  const plan = await prisma.orm.public.Plan.where({ goalId: goal.id })
    .select("graph", "lessonsAskedAt")
    .include("items", (items) =>
      items
        .where((item) => and(item.kind.in([...LEARN_KINDS]), item.status.eq("todo")))
        .orderBy((item) => item.position.asc())
        .limit(1)
        .select("lessonId", "skillId"),
    )
    .first();

  const courseIds = followedCourseIds({ goal, graph: parsePlanGraph(plan?.graph ?? null) });

  if (
    courseIds.length > 0 &&
    (await countRows(
      prisma.orm.public.Course.where((row) => and(row.id.in(courseIds), row.updatedAt.gt(after))),
    ))
  ) {
    return true;
  }

  // Today polls while the next topic is being outlined. A cancelled run may leave every row untouched.
  const next = plan?.items[0];

  if (watch !== "today" || !plan || next?.lessonId !== null) {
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

  const after = new Date(since - CLOCK_MARGIN_MS);

  if (owned.goal.updatedAt > after) {
    return { changed: true, status: "ready" };
  }

  const [plans, outlineChanged, sessions] = await Promise.all([
    countRows(
      prisma.orm.public.Plan.where((plan) =>
        and(
          or(
            plan.updatedAt.gt(after),
            plan.items.some((item) =>
              or(
                item.updatedAt.gt(after),
                item.lesson.some((lesson) => lesson.updatedAt.gt(after)),
              ),
            ),
          ),
          plan.goalId.eq(goalId),
        ),
      ),
    ),
    hasOutlineChanged({ after, goal: owned.goal, watch }),
    watch === "today"
      ? countRows(
          prisma.orm.public.StudySession.where((session) =>
            and(
              or(
                session.updatedAt.gt(after),
                session.blocks.some((block) =>
                  or(
                    block.updatedAt.gt(after),
                    block.lesson.some((lesson) => lesson.updatedAt.gt(after)),
                  ),
                ),
              ),
              session.goalId.eq(goalId),
              session.localDate.gte(new Date(since - SESSION_DAYS * MS_PER_DAY)),
              session.userId.eq(owned.userId),
            ),
          ),
        )
      : 0,
  ]);

  return { changed: outlineChanged || plans + sessions > 0, status: "ready" };
}
