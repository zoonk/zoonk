import "server-only";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { inWaves } from "@zoonk/utils/waves";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import {
  refreshGoalTestSummary,
  refreshTestSummary,
} from "../../learner/placement/_utils/test-sitting";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { isBookedExam } from "../../view-models/onboarding/onboarding-steps";
import { courseFollowersFilter } from "../products/course-release";
import { readsProductPage } from "../products/product-pages";
import { linkGoalSources } from "../sources/link-goal-sources";
import { followSourceRedirects, giveSources } from "../sources/own-sources";
import { isOtherCountryExam } from "./exam-country";
import { readExamJob } from "./exam-job";
import { WITH_EXAM, toExamReading } from "./exam-reading";
import { linkGoalNotice } from "./link-goal-notice";

export function countActiveExamGoals(examBlueprintId: string): Promise<number> {
  return db.$count(tables.goals, matching.goals({ examBlueprintId, status: "active" }));
}

/** A published page keeps its exam checked for the strangers who open it before anyone starts there. */
export async function hasExamPage(examBlueprintId: string): Promise<boolean> {
  const pages = await db.$count(
    tables.courses,
    matching.courses({ exam: { readings: { id: examBlueprintId } }, isPublished: true }),
  );

  return pages > 0;
}

const GOALS_CHECKED = 50;

/**
 * Learners booking their own day get nothing from the organizer's timetable. With no learner yet,
 * the exam's page still tells strangers when it is.
 */
export async function needsOrganizerDays(examBlueprintId: string): Promise<boolean> {
  const goals = await db.query.goals.findMany({
    columns: { details: true },
    limit: GOALS_CHECKED,
    orderBy: { id: "asc" },
    where: { examBlueprintId, kind: "exam", status: "active" },
  });

  if (goals.length === 0) {
    return hasExamPage(examBlueprintId);
  }

  return goals.some(
    (goal) =>
      !isBookedExam({ details: isJsonObject(goal.details) ? goal.details : {}, kind: "exam" }),
  );
}

export function countNextEditionGoals({
  after,
  examBlueprintId,
}: {
  after: Date;
  examBlueprintId: string;
}): Promise<number> {
  return db.$count(
    tables.goals,
    matching.goals({ examBlueprintId, status: "active", targetDate: { gt: after } }),
  );
}

/** The goals about the products `product` finds and the learners of their main courses. */
async function listProductGoalFilters(product: Filter<"products">) {
  const mainCourses = await db.query.courses.findMany({
    columns: { id: true },
    where: { isPinned: false, product, userId: { isNull: true } },
  });

  return [{ product }, ...mainCourses.flatMap((course) => courseFollowersFilter(course.id).OR)];
}

/** A source linked to a lesson counts the learners of the courses that teach that lesson. */
async function listLessonSourceGoalFilters(sourceId: string) {
  const chapters = await db.query.chapters.findMany({
    columns: { homeCourseId: true },
    where: {
      lessons: {
        lesson: { OR: [{ sources: { sourceId } }, { dataTables: { dataTable: { sourceId } } }] },
      },
    },
    with: { courses: { columns: { courseId: true } } },
  });

  const courseIds = new Set(
    chapters.flatMap((chapter) => [
      ...(chapter.homeCourseId ? [chapter.homeCourseId] : []),
      ...chapter.courses.map((course) => course.courseId),
    ]),
  );

  return [...courseIds].flatMap((courseId) => courseFollowersFilter(courseId).OR);
}

/** A product's page counts the goals about its product and the learners of its main courses. */
export async function countActiveSourceGoals(sourceId: string): Promise<number> {
  const [productGoals, lessonGoals] = await Promise.all([
    listProductGoalFilters(readsProductPage(sourceId)),
    listLessonSourceGoalFilters(sourceId),
  ]);

  return db.$count(
    tables.goals,
    matching.goals({
      OR: [
        { goalSources: { sourceId } },
        { examBlueprint: { sourceId } },
        ...productGoals,
        ...lessonGoals,
      ],
      status: "active",
    }),
  );
}

/** The product has active learners, counted as `countActiveSourceGoals` counts a product's page. */
export async function hasActiveProductGoals(productId: string): Promise<boolean> {
  const goal = await db.query.goals.findFirst({
    columns: { id: true },
    where: { OR: await listProductGoalFilters({ id: productId }), status: "active" },
  });

  return goal !== undefined;
}

/**
 * Also takes the options of the notice's choices that the learner's stated position or answers
 * name. Returns false without linking a notice of another country than the one the learner gave, or
 * one found for a job they have since corrected or picked another instead of.
 */
export async function linkGoalToExamBlueprint({
  examBlueprintId,
  goalId,
  job,
  replaces,
}: {
  examBlueprintId: string;
  goalId: string;
  /** The job the exam was looked for, when it was looked for one. */
  job?: string | null;
  /** The notice the goal was on when the search for this one began. */
  replaces?: string | null;
}): Promise<boolean> {
  const goal = await db.query.goals.findFirst({ columns: { userId: true }, where: { id: goalId } });

  if (!goal) {
    return false;
  }

  return writeLearnerChange(
    { goalIds: [goalId], planInputs: true, userId: goal.userId },
    async (tx) => {
      await lockSourceBlueprint(tx, examBlueprintId);

      const [notice, current] = await Promise.all([
        tx.query.examBlueprints.findFirst({ where: { id: examBlueprintId }, with: WITH_EXAM }),
        tx.query.goals.findFirst({ where: { id: goalId }, with: { plan: true } }),
      ]);

      const blueprint = notice && toExamReading(notice);

      if (
        !current ||
        !blueprint ||
        isOtherCountryExam({ blueprint, goal: current }) ||
        (job !== undefined && readExamJob(current) !== job) ||
        (replaces !== undefined &&
          current.examBlueprintId !== null &&
          ![examBlueprintId, replaces].includes(current.examBlueprintId))
      ) {
        return unchanged(false);
      }

      const changed = await linkGoalNotice(tx, {
        goal: current,
        reading: blueprint,
        wording: "store",
      });

      return changed ? true : unchanged(true);
    },
  );
}

export async function unlinkGoalFromSharedExam(goalId: string): Promise<void> {
  const goal = await db.query.goals.findFirst({ where: { id: goalId } });

  if (!goal) {
    return;
  }

  await writeLearnerChange(
    { goalIds: [goalId], planInputs: true, userId: goal.userId },
    async (tx) => {
      const updated = await tx
        .update(tables.goals)
        .set({ examBlueprintId: null, examId: null })
        .where(matching.goals({ exam: { visibility: "public" }, id: goalId }));

      if (!updated.rowCount) {
        return unchanged(null);
      }

      await refreshTestSummary({ goalId, tx });
    },
  );
}

/** Each learner's summary is its own transaction, so a popular notice's followers share the pool in small waves. */
const SUMMARIES_AT_ONCE = 4;

/** After a write to a notice, counts again the Focus test summaries it changed for its learners. */
export async function refreshFollowerSummaries(examBlueprintId: string): Promise<void> {
  const goals = await db.query.goals.findMany({
    columns: { details: true, id: true, userId: true },
    where: { examBlueprintId },
  });

  await inWaves(goals, SUMMARIES_AT_ONCE, (goal) => refreshGoalTestSummary(goal));
}

export async function linkGoalToResearchSources({
  goalId,
  sourceIds,
}: {
  goalId: string;
  sourceIds: string[];
}): Promise<void> {
  const goal = await db.query.goals.findFirst({
    columns: { organizationId: true, userId: true },
    where: { id: goalId },
  });

  if (!goal) {
    return;
  }

  // A run keeps the ids it was given, and an upload merged since then lives on as its shared copy.
  const current = await followSourceRedirects(sourceIds);

  await writeLearnerChange({ userId: goal.userId }, async (tx) => {
    const kept =
      current.length > 0
        ? await tx
            .insert(tables.learnerSources)
            .values(
              current.map((sourceId) => ({
                origin: "research" as const,
                sourceId,
                userId: goal.userId,
              })),
            )
            .onConflictDoNothing()
        : null;

    const linked = await linkGoalSources(tx, {
      goalId,
      origin: "research",
      sourceIds: current,
      userId: goal.userId,
    });

    const given = goal.organizationId
      ? await giveSources(tx, {
          organizationId: goal.organizationId,
          sourceIds: current,
          userId: goal.userId,
        })
      : 0;

    return (kept?.rowCount ?? 0) + linked + given === 0 ? unchanged(null) : null;
  });
}
