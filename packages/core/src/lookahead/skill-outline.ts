import "server-only";
import { and, or, prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getRequestPlatform } from "../analytics/request-platform";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { claimUsage } from "../entitlements/claim-usage";
import { type RefusedUsage } from "../entitlements/contract";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../language/reading-script/_utils/learner-script";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { getBandRank } from "../learner/placement/placement-graph";
import { libraryRowsFor } from "../library/_utils/library-visibility";
import { type CourseOutlineNeed } from "../library/curriculum/curriculum-scope";
import { toCourseReaders } from "../library/private-to";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { findSkillOutlineNeed, readSkillCourses } from "./plan-outline-needs";
import {
  type SkillOutlineAskRef,
  hasFreshSkillOutlineAsk,
  takeSkillOutlineAsk,
} from "./skill-outline-ask";
import { type SkillOutline } from "./skill-outline-contract";

type OwnedSkillOutline<TResult> = TResult | { status: "notFound" } | { status: "unauthorized" };

async function findSkillCourse({ goalId, skillId }: { goalId: string; skillId: string }) {
  const plan = await prisma.orm.public.Plan.where({ goalId })
    .select("graph")
    .include("goal", (goal) => goal.select("primaryCourseId"))
    .first();

  const courseId = plan
    ? readSkillCourses({
        graph: plan.graph,
        primaryCourseId: related(plan.goal).primaryCourseId,
      }).get(skillId)
    : undefined;

  if (!courseId) {
    return null;
  }

  return prisma.orm.public.Course.where({ id: courseId })
    .select("id", "organizationId", "userId", "visibility")
    .first();
}

type SkillCourse = NonNullable<Awaited<ReturnType<typeof findSkillCourse>>>;

async function listSkillChapters({
  course,
  skillId,
}: {
  course: SkillCourse;
  skillId: string;
}): Promise<SkillOutline["chapters"]> {
  const chapters = await prisma.orm.public.Chapter.where(libraryRowsFor(toCourseReaders(course)))
    .where((row) =>
      and(
        or(
          row.goalSkills.some((goalSkill) => goalSkill.skillId.eq(skillId)),
          row.lessons.some((lesson) =>
            lesson.lesson.some((lessonRow) =>
              lessonRow.skills.some((skill) => skill.skillId.eq(skillId)),
            ),
          ),
        ),
        row.courses.some((courseRow) => courseRow.courseId.eq(course.id)),
        row.lessons.some(),
      ),
    )
    .select("id", "title")
    .include("courses", (courses) =>
      courses.where({ courseId: course.id }).select("level", "position"),
    )
    .all();

  const compare = (first: (typeof chapters)[number], second: (typeof chapters)[number]) => {
    const [a] = first.courses;
    const [b] = second.courses;

    if (!a || !b) {
      return 0;
    }

    return getBandRank(a.level) - getBandRank(b.level) || a.position - b.position;
  };

  return chapters
    .toSorted(compare)
    .map((chapter) => ({ chapterId: chapter.id, title: chapter.title }));
}

/** Returns notFound for a skill outside the learner's plan; writing means the learner's own ask is still being written. */
export async function getSkillOutline({
  goalId,
  skillId,
}: {
  goalId: string;
  skillId: string;
}): Promise<OwnedSkillOutline<{ outline: SkillOutline; status: "ready" }>> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const course = isUuid(skillId) ? await findSkillCourse({ goalId, skillId }) : null;

  if (!course) {
    return { status: "notFound" };
  }

  const chapters = await listSkillChapters({ course, skillId });

  if (chapters.length > 0) {
    return {
      outline: {
        chapters: await inLearnerScript(chapters, {
          language: getGoalContentLanguage(owned.goal),
          userId: owned.userId,
        }),
        status: "ready",
      },
      status: "ready",
    };
  }

  const status = (await hasFreshSkillOutlineAsk({ goalId, skillId })) ? "writing" : "available";
  return { outline: { chapters, status }, status: "ready" };
}

/** On start, generate need's band with skillId's chapter first, and end `ask` when that run ends; usage and the ask are already saved. */
export type SkillOutlineRequest =
  | { status: "ready" }
  | { status: "unavailable" }
  | { status: "writing" }
  | {
      analytics: {
        distinctId: string;
        goalId: string;
        holdId?: string;
        platform: AnalyticsPlatform | null;
      };
      ask: SkillOutlineAskRef;
      forGuest: boolean;
      need: CourseOutlineNeed;
      status: "start";
    }
  | { decision: RefusedUsage; status: "refused" };

/**
 * Learner action only. A topic no chapter teaches yet is claimed once across retries, even while
 * another run writes its course: that run may not cover it, and the outline workflow waits its turn.
 */
export async function requestSkillOutline({
  goalId,
  skillId,
}: {
  goalId: string;
  skillId: string;
}): Promise<OwnedSkillOutline<SkillOutlineRequest>> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  if (!isUuid(skillId)) {
    return { status: "notFound" };
  }

  const [found, course] = await Promise.all([
    findSkillOutlineNeed({ goalId, skillId }),
    findSkillCourse({ goalId, skillId }),
  ]);

  if (!course) {
    return { status: "notFound" };
  }

  if (!found) {
    const chapters = await listSkillChapters({ course, skillId });
    return { status: chapters.length > 0 ? "ready" : "unavailable" };
  }

  if (found.status === "taught") {
    await refreshGoalPath({ goalId, keepsOpenUndo: true });

    return { status: "ready" };
  }

  const decision = await claimUsage({
    generated: true,
    kind: "outline",
    subject: { goalId },
    targetId: skillId,
  });

  if (decision.status === "unauthorized") {
    return decision;
  }

  if (decision.status !== "allowed") {
    return { decision, status: "refused" };
  }

  const ask = await takeSkillOutlineAsk({ goalId, now: new Date(), skillId });

  if (!ask) {
    return { status: "writing" };
  }

  const user = await prisma.orm.public.User.where({ id: owned.userId })
    .select("isAnonymous")
    .first();

  return {
    analytics: {
      distinctId: owned.userId,
      goalId,
      ...(decision.holdId && { holdId: decision.holdId }),
      platform: await getRequestPlatform(),
    },
    ask,
    forGuest: user?.isAnonymous ?? false,
    need: found.need,
    status: "start",
  };
}
