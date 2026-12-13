import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { citedSourceSelect } from "../../library/sources/source-citation";
import { withLearnerVersionRows } from "../../library/variants/learner-versions";

export const playableStepInclude = {
  mediaAsset: true,
  optionPictures: { include: { mediaAsset: true } },
  source: { select: { ...citedSourceSelect, kind: true, mimeType: true, visibility: true } },
};

export function ownExplanationItems(userId: string) {
  return {
    select: { id: true },
    take: 1,
    where: { plan: { goal: { kind: "explain" as const, userId } } },
  };
}

export function isOwnExplanation(lesson: { planItems: readonly unknown[] }): boolean {
  return lesson.planItems.length > 0;
}

export function startableLessonWhere(userId: string) {
  return {
    contentStatus: "completed" as const,
    steps: { some: CURRENT_STEPS },
    ...libraryRowsVisibleTo(userId),
  };
}

export function findStartableLesson({ lessonId, userId }: { lessonId: string; userId: string }) {
  return prisma.lesson.findFirst({
    select: {
      _count: { select: { steps: { where: CURRENT_STEPS } } },
      homeChapterId: true,
      id: true,
      planItems: ownExplanationItems(userId),
      title: true,
    },
    where: { ...startableLessonWhere(userId), id: lessonId },
  });
}

function lessonVersion({
  lessonId,
  userId,
  version,
}: {
  lessonId: string;
  userId: string;
  version: number | null;
}) {
  return {
    steps: {
      orderBy: { position: "asc" as const },
      where: version === null ? CURRENT_STEPS : { version },
    },
    where: {
      id: lessonId,
      ...(version === null && { contentStatus: "completed" as const }),
      ...libraryRowsVisibleTo(userId),
    },
  };
}

export async function findCompletionLesson({
  lessonId,
  userId,
  version,
}: Parameters<typeof lessonVersion>[0]) {
  const query = lessonVersion({ lessonId, userId, version });

  const lesson = await prisma.lesson.findFirst({
    select: {
      id: true,
      identityKey: true,
      language: true,
      planItems: ownExplanationItems(userId),
      sentenceOrdersAttempts: true,
      skills: { select: { skillId: true } },
      steps: {
        ...query.steps,
        include: { mediaAsset: true, variants: { select: { id: true, stepId: true } } },
        omit: { marks: true, stagedItem: true },
      },
      targetLanguage: true,
    },
    where: query.where,
  });

  if (!lesson || !lesson.steps.some((step) => step.variants.length > 0)) {
    return lesson;
  }

  return {
    ...lesson,
    steps: await withLearnerVersionRows({ lessonId, rows: lesson.steps, userId }),
  };
}

/** An explicit version serves its original screens even after replacement; null uses the current published version. */
export async function findPlayableLessonRow({
  lessonId,
  userId,
  version = null,
}: {
  lessonId: string;
  userId: string;
  version?: number | null;
}) {
  const query = lessonVersion({ lessonId, userId, version });

  const lesson = await prisma.lesson.findFirst({
    include: {
      planItems: ownExplanationItems(userId),
      skills: { select: { skillId: true } },
      steps: { ...query.steps, include: playableStepInclude },
    },
    omit: { spec: true, summary: true },
    where: query.where,
  });

  return lesson
    ? { ...lesson, steps: await withLearnerVersionRows({ lessonId, rows: lesson.steps, userId }) }
    : null;
}

/** Completed runs must bound answers with until; otherwise a later run can select the wrong version. */
export async function findOpenedVersion({
  lessonId,
  since,
  stepIds = [],
  until,
  userId,
}: {
  lessonId: string;
  since?: Date;
  stepIds?: readonly string[];
  until?: Date;
  userId: string;
}): Promise<number | null> {
  const opened =
    stepIds.length > 0
      ? await prisma.step.findFirst({
          select: { version: true },
          where: { id: { in: [...stepIds] }, lessonId },
        })
      : await prisma.attempt
          .findFirst({
            orderBy: { answeredAt: "desc" },
            select: { step: { select: { version: true } } },
            where: { answeredAt: { gte: since, lte: until }, step: { lessonId }, userId },
          })
          .then((attempt) => attempt?.step ?? null);

  return opened?.version ?? null;
}

/** Includes replaced screens for already-open runs; recording still requires an open run of a published lesson. */
export async function findPlayableStepRows({
  stepIds,
  tx = prisma,
  userId,
  learnerVersions = true,
}: {
  stepIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
  learnerVersions?: boolean;
}) {
  if (stepIds.length === 0) {
    return [];
  }

  const rows = await tx.step.findMany({
    include: {
      ...playableStepInclude,
      lesson: {
        select: {
          id: true,
          language: true,
          level: true,
          planItems: ownExplanationItems(userId),
          sentenceOrdersAttempts: true,
          skills: {
            orderBy: [{ createdAt: "asc" }, { skillId: "asc" }],
            select: { skillId: true },
          },
          targetLanguage: true,
        },
      },
    },
    where: { id: { in: [...stepIds] }, lesson: libraryRowsVisibleTo(userId) },
  });

  if (!learnerVersions) {
    return rows;
  }

  const lessonIds = [...new Set(rows.map((row) => row.lessonId))];

  const groups = await Promise.all(
    lessonIds.map((lessonId) =>
      withLearnerVersionRows({
        lessonId,
        rows: rows.filter((row) => row.lessonId === lessonId),
        userId,
      }),
    ),
  );

  return groups.flat();
}

export async function findPlayableStepRow({ stepId, userId }: { stepId: string; userId: string }) {
  const [row] = await findPlayableStepRows({ stepIds: [stepId], userId });
  return row ?? null;
}

/** Untagged screens train the lesson's first skill, so misses remain schedulable in the notebook. */
export function getAnswerSkillId({
  lessonSkillIds,
  stepSkillId,
}: {
  lessonSkillIds: string[];
  stepSkillId: string | null;
}): string | null {
  return stepSkillId ?? lessonSkillIds[0] ?? null;
}
