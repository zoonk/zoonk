import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type QuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation";
import { and, found, listOf, prisma, toJson } from "@zoonk/db";
import { buildLessonIdentityKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getGoalsCacheTag, getLibraryLessonCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { createGoalPath } from "../../plans/create-goal-plan";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { createLibraryLesson } from "../lessons/create-library-lesson";
import { startLessonVersion } from "../lessons/lesson-versions";
import { STEP_CONTRACT_VERSION } from "../steps/contract/step-contract";
import { type ExplanationStep } from "./explanation-steps";

const EXPLANATION_MINUTES = 4;

type SavableExplanation = Pick<QuickExplanation, "description" | "goFurther" | "recap" | "title">;

type ExplanationScope = { language: string; ownerId: string | null };

export type SavedExplanation = { lessonId: string; status: "busy" | "reused" | "saved" };

export async function findExplanationLesson({
  ownerId,
  skillId,
}: {
  ownerId: string | null;
  skillId: string;
}): Promise<string | null> {
  const lesson = await prisma.orm.public.Lesson.where(libraryRowsVisibleTo(ownerId))
    .where((row) =>
      and(
        row.contentStatus.eq("completed"),
        row.level.eq("overview"),
        row.skills.some((skill) => skill.skillId.eq(skillId)),
      ),
    )
    .orderBy((row) => row.createdAt.asc())
    .select("id")
    .first();

  return lesson?.id ?? null;
}

async function publishSteps({
  explanation,
  lessonId,
  provenance,
  skillId,
  steps,
  workflowRunId,
}: {
  explanation: SavableExplanation;
  lessonId: string;
  provenance: LibraryProvenance;
  skillId: string;
  steps: readonly ExplanationStep[];
  workflowRunId: string;
}): Promise<boolean> {
  const saved = await prisma.transaction(async (tx) => {
    const claimed = await tx.orm.public.Lesson.where({
      contentRunId: workflowRunId,
      contentStatus: "running",
      id: lessonId,
    }).updateAndCount({
      contentStatus: "completed",
      relatedQuestions: explanation.goFurther.relatedQuestions,
      summary: { ideas: explanation.recap.map((text) => ({ text })) },
    });

    if (claimed === 0) {
      return false;
    }

    const version = await startLessonVersion(tx, lessonId);

    await tx.orm.public.Step.createAndCount(
      steps.map((step, position) => ({
        content: toJson(step.content),
        contractVersion: STEP_CONTRACT_VERSION,
        kind: step.kind,
        lessonId,
        position,
        skillId,
        version,
        ...toProvenanceData(provenance),
      })),
    );

    return true;
  });

  if (saved) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }

  return saved;
}

/** Internal workflow bridge: the owner must come from the goal the public boundary authorized. */
export async function saveExplanationLesson({
  explanation,
  key,
  provenance,
  scope,
  skillId,
  steps,
  workflowRunId,
}: {
  explanation: SavableExplanation;
  /** Names a lesson that isn't its skill's one explanation, such as the practice that follows it. */
  key?: string;
  provenance: LibraryProvenance;
  scope: ExplanationScope;
  skillId: string;
  steps: readonly ExplanationStep[];
  workflowRunId: string;
}): Promise<SavedExplanation> {
  const identityKey = scopeIdentityKey({
    key:
      key ??
      buildLessonIdentityKey({
        courseId: null,
        level: "overview",
        skillIds: [skillId],
        targetLanguage: null,
      }),
    ownerId: scope.ownerId,
  });

  const { lesson } = await createLibraryLesson({
    description: explanation.description,
    estimatedMinutes: EXPLANATION_MINUTES,
    homeChapterId: null,
    identityKey,
    language: scope.language,
    level: "overview",
    ownerId: scope.ownerId,
    provenance,
    skillIds: [skillId],
    targetLanguage: null,
    title: explanation.title,
  });

  const claim = await claimLibraryGeneration({
    id: lesson.id,
    target: "lessonContent",
    workflowRunId,
  });

  if (claim !== "claimed") {
    return { lessonId: lesson.id, status: claim === "completed" ? "reused" : "busy" };
  }

  const saved = await publishSteps({
    explanation,
    lessonId: lesson.id,
    provenance,
    skillId,
    steps,
    workflowRunId,
  });

  return { lessonId: lesson.id, status: saved ? "saved" : "busy" };
}

export async function linkExplanationToGoal({
  courseId,
  goalId,
  relatedQuestions,
  skill,
}: {
  courseId: string | null;
  goalId: string;
  relatedQuestions: string[];
  skill: { id: string; name: string };
}): Promise<void> {
  await createGoalPath({
    goalId,
    graph: {
      skills: [
        { area: null, lessons: 1, name: skill.name, round: 0, skillId: skill.id, weight: null },
      ],
    },
  });

  await saveExplanationLink({ courseId, goalId, relatedQuestions });
}

async function saveExplanationLink({
  courseId,
  goalId,
  relatedQuestions,
}: {
  courseId: string | null;
  goalId: string;
  relatedQuestions: string[];
}): Promise<void> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).first();

  if (!goal) {
    return;
  }

  const planInputs = goal.primaryCourseId === null && courseId !== null;

  const marker = { planInputs, userId: goal.userId };

  const retry = await writeLearnerChange(marker, async (tx) => {
    const current = await tx.orm.public.Goal.where({ id: goalId }).first();

    if (!current) {
      return unchanged(false);
    }

    if ((current.primaryCourseId === null && courseId !== null) !== planInputs) {
      return unchanged(true);
    }

    const details = isJsonObject(current.details) ? current.details : {};
    const primaryCourseId = current.primaryCourseId ?? courseId;

    if (
      primaryCourseId === current.primaryCourseId &&
      isDeepStrictEqual(details.relatedQuestions, relatedQuestions)
    ) {
      return unchanged(false);
    }

    await found(
      tx.orm.public.Goal.where({ id: goalId }).updateAll({
        details: { ...details, relatedQuestions },
        primaryCourseId,
      }),
    );

    return false;
  });

  if (retry) {
    return saveExplanationLink({ courseId, goalId, relatedQuestions });
  }

  revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
}

export async function linkGoFurtherCourse({
  courseId,
  goalId,
  lessonId,
}: {
  courseId: string;
  goalId: string;
  lessonId: string;
}): Promise<void> {
  const [goal] = await Promise.all([
    prisma.orm.public.Goal.where({ id: goalId }).select("primaryCourseId", "userId").first(),
    prisma.orm.public.Lesson.where({ goFurtherCourseId: null, id: lessonId }).updateAndCount({
      goFurtherCourseId: courseId,
    }),
  ]);

  if (!goal || goal.primaryCourseId) {
    return;
  }

  const marker = { planInputs: true, userId: goal.userId };

  await writeLearnerChange(marker, async (tx) => {
    const updated = await tx.orm.public.Goal.where({
      id: goalId,
      primaryCourseId: null,
    }).updateAndCount({ primaryCourseId: courseId });

    if (updated === 0) {
      return unchanged(null);
    }
  });

  revalidateCacheTags([getGoalsCacheTag(goal.userId)]);
}

export function readRelatedQuestions(details: Record<string, unknown>): string[] {
  const questions = details.relatedQuestions;

  return Array.isArray(questions)
    ? questions.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

export async function findExplanationGoFurther(
  lessonId: string,
): Promise<{ courseId: string | null; relatedQuestions: string[] }> {
  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId })
    .select("relatedQuestions")
    .include("goFurtherCourse", (goFurtherCourse) => goFurtherCourse.select("id", "visibility"))
    .first();

  const course = lesson?.goFurtherCourse;

  return {
    courseId: course?.visibility === "public" ? course.id : null,
    relatedQuestions: listOf(lesson?.relatedQuestions ?? null),
  };
}
