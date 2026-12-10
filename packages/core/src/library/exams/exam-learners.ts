import "server-only";
import {
  type Goal,
  type GoalKind,
  type Plan,
  type ProductWhereInput,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { inWaves } from "@zoonk/utils/waves";
import { findNamedChoices } from "../../exams/choices/named-exam-choices";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import {
  refreshGoalTestSummary,
  refreshTestSummary,
} from "../../learner/placement/_utils/test-sitting";
import { getPlanState } from "../../plans/_utils/plan-context";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { applyPlanOperations } from "../../plans/path/plan-operations";
import { isExamCountryOwed } from "../../view-models/onboarding/onboarding-steps";
import { getReferenceSyllabusNeed } from "../curriculum/goal-curriculum-inputs";
import { toExamIdentity, toSharedContext } from "../curriculum/shared-graph-prompt";
import { courseFollowersFilter } from "../products/course-release";
import { readsProductPage } from "../products/product-pages";
import { linkGoalSources } from "../sources/link-goal-sources";
import { followSourceRedirects } from "../sources/own-sources";
import { type ExamStructure, examStructureSchema } from "./blueprint-contract";
import { readTestedLanguage } from "./blueprint-language";
import { isOtherCountryExam } from "./exam-country";
import { toLearnerBlueprint } from "./words/learner-exam";

export function countActiveExamGoals(examBlueprintId: string): Promise<number> {
  return prisma.goal.count({ where: { examBlueprintId, status: "active" } });
}

export function countNextEditionGoals({
  after,
  examBlueprintId,
}: {
  after: Date;
  examBlueprintId: string;
}): Promise<number> {
  return prisma.goal.count({
    where: { examBlueprintId, status: "active", targetDate: { gt: after } },
  });
}

/** The goals about the products `product` finds and the learners of their main courses. */
async function listProductGoalFilters(product: ProductWhereInput) {
  const mainCourses = await prisma.course.findMany({
    select: { id: true },
    where: { isPinned: false, product, userId: null },
  });

  return [{ product }, ...mainCourses.flatMap((course) => courseFollowersFilter(course.id).OR)];
}

/** A source linked to a lesson counts the learners of the courses that teach that lesson. */
async function listLessonSourceGoalFilters(sourceId: string) {
  const chapters = await prisma.chapter.findMany({
    select: { courses: { select: { courseId: true } }, homeCourseId: true },
    where: {
      lessons: {
        some: {
          lesson: {
            OR: [
              { sources: { some: { sourceId } } },
              { dataTables: { some: { dataTable: { sourceId } } } },
            ],
          },
        },
      },
    },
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

  return prisma.goal.count({
    where: {
      OR: [
        { goalSources: { some: { sourceId } } },
        { examBlueprint: { sourceId } },
        ...productGoals,
        ...lessonGoals,
      ],
      status: "active",
    },
  });
}

/** The product has active learners, counted as `countActiveSourceGoals` counts a product's page. */
export async function hasActiveProductGoals(productId: string): Promise<boolean> {
  const goal = await prisma.goal.findFirst({
    select: { id: true },
    where: { OR: await listProductGoalFilters({ id: productId }), status: "active" },
  });

  return goal !== null;
}

async function saveNamedChoices(
  tx: TransactionClient,
  { goal, structure }: { goal: Goal & { plan: Plan | null }; structure: ExamStructure | undefined },
): Promise<boolean> {
  const { plan } = goal;

  if (!plan || !structure || goal.kind !== "exam") {
    return false;
  }

  const state = getPlanState({ goal, plan });
  const named = findNamedChoices({ goal, picks: state.settings, structure });

  if (named.length === 0) {
    return false;
  }

  const applied = applyPlanOperations({
    goalKind: goal.kind,
    operations: named.map((choice) => ({ kind: "setExamChoice" as const, ...choice })),
    state,
    today: new Date(),
  });

  if ("error" in applied) {
    return false;
  }

  await tx.plan.update({ data: { settings: applied.state.settings }, where: { id: plan.id } });
  return true;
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
  const goal = await prisma.goal.findUnique({ select: { userId: true }, where: { id: goalId } });

  if (!goal) {
    return false;
  }

  return writeLearnerChange(
    { goalIds: [goalId], planInputs: true, userId: goal.userId },
    async (tx) => {
      await lockSourceBlueprint(tx, examBlueprintId);

      const [blueprint, current] = await Promise.all([
        tx.examBlueprint.findUnique({ where: { id: examBlueprintId } }),
        tx.goal.findUnique({ include: { plan: true }, where: { id: goalId } }),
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
        await tx.goal.update({
          data: { examBlueprintId, targetLanguage: language },
          where: { id: goalId },
        });
      }

      const picked = await saveNamedChoices(tx, { goal: current, structure });

      if (!linked && !picked) {
        return unchanged(true);
      }

      await refreshTestSummary({ goalId, tx });
      return true;
    },
  );
}

export async function unlinkGoalFromSharedExam(goalId: string): Promise<void> {
  const goal = await prisma.goal.findUnique({ where: { id: goalId } });

  if (!goal) {
    return;
  }

  await writeLearnerChange(
    { goalIds: [goalId], planInputs: true, userId: goal.userId },
    async (tx) => {
      const updated = await tx.goal.updateMany({
        data: { examBlueprintId: null },
        where: { examBlueprint: { is: { visibility: "public" } }, id: goalId },
      });

      if (updated.count === 0) {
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
  const goals = await prisma.goal.findMany({
    select: { details: true, id: true, userId: true },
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
  const goal = await prisma.goal.findUnique({ select: { userId: true }, where: { id: goalId } });

  if (!goal) {
    return;
  }

  // A run keeps the ids it was given, and an upload merged since then lives on as its shared copy.
  const current = await followSourceRedirects(sourceIds);

  await writeLearnerChange({ userId: goal.userId }, async (tx) => {
    const kept = await tx.learnerSource.createMany({
      data: current.map((sourceId) => ({
        origin: "research" as const,
        sourceId,
        userId: goal.userId,
      })),
      skipDuplicates: true,
    });

    const linked = await linkGoalSources(tx, {
      goalId,
      origin: "research",
      sourceIds: current,
      userId: goal.userId,
    });

    return kept.count + linked === 0 ? unchanged(null) : null;
  });
}

export async function getResearchGoal(goalId: string) {
  const goal = await prisma.goal.findUnique({
    select: {
      contentCountry: true,
      details: true,
      goalSources: {
        orderBy: { createdAt: "asc" },
        select: { sourceId: true },
        where: { origin: "upload" },
      },
      id: true,
      kind: true,
      language: true,
      prompt: true,
      targetDate: true,
      title: true,
      userId: true,
    },
    where: { id: goalId },
  });

  if (!goal) {
    return null;
  }

  const { goalSources, targetDate: _targetDate, ...rest } = goal;
  const details = isJsonObject(goal.details) ? goal.details : {};

  return {
    ...rest,
    awaitingCountry: isExamCountryOwed({ details, kind: goal.kind }),
    referenceSyllabi: getReferenceSyllabusNeed(goal),
    uploadIds: goalSources.map((link) => link.sourceId),
  };
}

/** The position decides which notice research reads; the plan's own call keeps it from providers that train. */
function toResearchedExam({ details, title }: { details: unknown; title: string }): string {
  const name = toExamIdentity({ details, exams: [] });
  const position = getString(details, "targetPosition")?.trim();

  return name && position ? `${name}, ${position}` : (name ?? title);
}

/** What the learner typed, after the title onboarding gave it. */
export function toLearnerWords(goal: { prompt: string; title: string }): string {
  return `${goal.title}\n${goal.prompt}`;
}

export function toResearchPlanInput(goal: {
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
