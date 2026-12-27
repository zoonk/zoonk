import "server-only";
import { type Filter, type GoalKind, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { inWaves } from "@zoonk/utils/waves";
import { saveNamedChoices } from "../../exams/choices/save-linked-choices";
import { findGoalClarifications } from "../../goals/find-goal-clarifications";
import { type GoalClarification, composeGoalWords } from "../../goals/goal-clarifications";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import {
  refreshGoalTestSummary,
  refreshTestSummary,
} from "../../learner/placement/_utils/test-sitting";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { isExamCountryOwed } from "../../view-models/onboarding/onboarding-steps";
import { getReferenceSyllabusNeed } from "../curriculum/goal-curriculum-inputs";
import { toSharedContext } from "../curriculum/shared-graph-prompt";
import { courseFollowersFilter } from "../products/course-release";
import { readsProductPage } from "../products/product-pages";
import { linkGoalSources } from "../sources/link-goal-sources";
import { followSourceRedirects, giveSources } from "../sources/own-sources";
import { examStructureSchema } from "./blueprint-contract";
import { readTestedLanguage } from "./blueprint-language";
import { isOtherCountryExam } from "./exam-country";
import { toLearnerBlueprint } from "./words/learner-exam";

export function countActiveExamGoals(examBlueprintId: string): Promise<number> {
  return db.$count(tables.goals, matching.goals({ examBlueprintId, status: "active" }));
}

/** A published page keeps its exam checked for the strangers who open it before anyone starts there. */
export async function hasExamPage(examBlueprintId: string): Promise<boolean> {
  const pages = await db.$count(
    tables.courses,
    matching.courses({ examBlueprintId, isPublished: true }),
  );

  return pages > 0;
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
 * name. Returns false without linking a notice of another country than the one the learner gave.
 */
export async function linkGoalToExamBlueprint({
  examBlueprintId,
  goalId,
}: {
  examBlueprintId: string;
  goalId: string;
}): Promise<boolean> {
  const goal = await db.query.goals.findFirst({ columns: { userId: true }, where: { id: goalId } });

  if (!goal) {
    return false;
  }

  return writeLearnerChange(
    { goalIds: [goalId], planInputs: true, userId: goal.userId },
    async (tx) => {
      await lockSourceBlueprint(tx, examBlueprintId);

      const [blueprint, current] = await Promise.all([
        tx.query.examBlueprints.findFirst({ where: { id: examBlueprintId } }),
        tx.query.goals.findFirst({ where: { id: goalId }, with: { plan: true } }),
      ]);

      if (!current || !blueprint || isOtherCountryExam({ blueprint, goal: current })) {
        return unchanged(false);
      }

      const read = await toLearnerBlueprint(
        { blueprint, language: current.language, wording: "store" },
        tx,
      );

      const structure = examStructureSchema.safeParse(read.structure).data;
      const targetLanguage = readTestedLanguage(blueprint.structure);

      const language =
        current.kind === "exam" && targetLanguage ? targetLanguage : current.targetLanguage;

      const linked =
        current.examBlueprintId !== examBlueprintId || current.targetLanguage !== language;

      if (linked) {
        foundRow(
          await tx
            .update(tables.goals)
            .set({ examBlueprintId, targetLanguage: language })
            .where(eq(tables.goals.id, goalId))
            .returning({ id: tables.goals.id }),
        );
      }

      const picked = await saveNamedChoices(tx, {
        goal: current,
        moving: current.examBlueprintId !== examBlueprintId,
        structure,
      });

      if (!linked && !picked) {
        return unchanged(true);
      }

      await refreshTestSummary({ goalId, tx });
      return true;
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
        .set({ examBlueprintId: null })
        .where(matching.goals({ examBlueprint: { visibility: "public" }, id: goalId }));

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

export async function getResearchGoal(goalId: string) {
  const goal = await db.query.goals.findFirst({
    columns: {
      contentCountry: true,
      details: true,
      examBlueprintId: true,
      id: true,
      kind: true,
      language: true,
      onboardingDraftId: true,
      prompt: true,
      title: true,
      userId: true,
    },
    where: { id: goalId },
    with: {
      goalSources: {
        columns: { sourceId: true },
        orderBy: { createdAt: "asc" },
        where: { origin: "upload" },
      },
    },
  });

  if (!goal) {
    return null;
  }

  const { goalSources, onboardingDraftId: _draftId, ...rest } = goal;
  const details = isJsonObject(goal.details) ? goal.details : {};

  return {
    ...rest,
    awaitingCountry: isExamCountryOwed({ details, kind: goal.kind }),
    clarifications: await findGoalClarifications(goal),
    referenceSyllabi: getReferenceSyllabusNeed(goal),
    uploadIds: goalSources.map((link) => link.sourceId),
  };
}

/** The position decides which notice research reads; the plan's own call keeps it from providers that train. */
function toResearchedExam({ details, title }: { details: unknown; title: string }): string {
  const name = getString(details, "examName")?.trim() || null;
  const position = getString(details, "targetPosition")?.trim();

  return name && position ? `${name}, ${position}` : (name ?? title);
}

/** What the learner typed and answered, after the title onboarding gave it. */
export function toLearnerWords(goal: {
  clarifications: readonly GoalClarification[];
  prompt: string;
  title: string;
}): string {
  return `${goal.title}\n${composeGoalWords(goal)}`;
}

export function toResearchPlanInput(goal: {
  clarifications: readonly GoalClarification[];
  contentCountry: string | null;
  details: unknown;
  kind: GoalKind;
  prompt: string;
  title: string;
  uploadIds: readonly string[];
}): { details: string; goal: string; personal: boolean } {
  const details = isJsonObject(goal.details) ? goal.details : {};
  const ownMaterial = goal.uploadIds.length > 0 || details.materialIntent === "exam";

  if (ownMaterial) {
    return { details: JSON.stringify(details), goal: toLearnerWords(goal), personal: true };
  }

  return {
    details:
      toSharedContext(details, {
        contentCountry: goal.kind === "exam" ? goal.contentCountry : null,
      }) ?? "none",
    goal: goal.kind === "exam" ? toResearchedExam({ details, title: goal.title }) : goal.title,
    personal: false,
  };
}
