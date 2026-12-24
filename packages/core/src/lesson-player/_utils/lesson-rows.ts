import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import {
  CURRENT_STEPS,
  stepsOfVersion,
  stepsPlayableBy,
} from "../../library/lessons/lesson-versions";
import { citedSourceSelect } from "../../library/sources/source-citation";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { type LessonPlace } from "../lesson-place-contract";

export const playableStepInclude = {
  mediaAsset: true,
  optionPictures: { include: { mediaAsset: true } },
  source: { select: { ...citedSourceSelect, kind: true, mimeType: true, visibility: true } },
};

export function ownExplanationItems(userId: string | null) {
  return {
    select: { id: true },
    take: 1,
    where: userId ? { plan: { goal: { kind: "explain" as const, userId } } } : { id: { in: [] } },
  };
}

export function isOwnExplanation(lesson: { planItems: readonly unknown[] }): boolean {
  return lesson.planItems.length > 0;
}

export function startableLessonWhere(userId: string | null) {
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
  /** Null when an organization gave the lesson, which is what lets its people read it. */
  userId: string | null;
  version: number | null;
}) {
  return {
    steps: { orderBy: { position: "asc" as const }, where: stepsOfVersion(version) },
    where: {
      id: lessonId,
      ...(version === null && { contentStatus: "completed" as const }),
      ...(userId && libraryRowsVisibleTo(userId)),
    },
  };
}

export async function findCompletionLesson({
  lessonId,
  userId,
  version,
}: Parameters<typeof lessonVersion>[0]) {
  const query = lessonVersion({ lessonId, userId, version });

  return prisma.lesson.findFirst({
    select: {
      id: true,
      identityKey: true,
      language: true,
      planItems: ownExplanationItems(userId),
      sentenceOrdersAttempts: true,
      skills: { orderBy: [{ createdAt: "asc" }, { skillId: "asc" }], select: { skillId: true } },
      steps: {
        ...query.steps,
        include: { mediaAsset: true },
        omit: { marks: true, stagedItem: true },
      },
      targetLanguage: true,
    },
    where: query.where,
  });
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

  return prisma.lesson.findFirst({
    include: {
      planItems: ownExplanationItems(userId),
      skills: { select: { skillId: true } },
      steps: { ...query.steps, include: playableStepInclude },
    },
    omit: { spec: true, summary: true },
    where: query.where,
  });
}

/** The version of the learner's newest answer since `since`, else of the screens `stepIds` name (newest first). */
export async function findOpenedVersion({
  client = prisma,
  lessonId,
  since,
  stepIds = [],
  userId,
}: {
  client?: TransactionClient;
  lessonId: string;
  since?: Date;
  stepIds?: readonly string[];
  userId: string;
}): Promise<number | null> {
  const answered = since
    ? await client.attempt.findFirst({
        orderBy: { answeredAt: "desc" },
        select: { step: { select: { version: true } } },
        where: {
          ...NOT_MISTAKE_PRACTICE,
          answeredAt: { gte: since },
          step: { lessonId, staged: false },
          userId,
        },
      })
    : null;

  if (answered?.step || stepIds.length === 0) {
    return answered?.step?.version ?? null;
  }

  const named = await client.step.findFirst({
    orderBy: { version: "desc" },
    select: { version: true },
    where: { id: { in: [...stepIds] }, lessonId, staged: false },
  });

  return named?.version ?? null;
}

/**
 * The version the learner's unfinished sittings play, even after a background fix replaced it:
 * their newest answer's, else the screens they reached. Null when they have no progress yet.
 */
export function findSittingVersion({
  client,
  completions,
  excusedStepIds = [],
  lessonId,
  places,
  since,
  userId,
}: {
  client?: TransactionClient;
  completions: readonly { stepId: string }[];
  excusedStepIds?: readonly string[];
  lessonId: string;
  places: readonly LessonPlace[];
  since: Date;
  userId: string;
}): Promise<number | null> {
  return findOpenedVersion({
    client,
    lessonId,
    since,
    stepIds: [
      ...excusedStepIds,
      ...completions.map((item) => item.stepId),
      ...places.map((place) => place.stepId),
    ],
    userId,
  });
}

function stepRowInclude(userId: string | null) {
  return {
    ...playableStepInclude,
    lesson: {
      select: {
        id: true,
        language: true,
        level: true,
        planItems: ownExplanationItems(userId),
        sentenceOrdersAttempts: true,
        skills: {
          orderBy: [{ createdAt: "asc" as const }, { skillId: "asc" as const }],
          select: { skillId: true },
        },
        targetLanguage: true,
      },
    },
  };
}

/** Recording still requires an open run of a published lesson. */
export async function findPlayableStepRows({
  stepIds,
  tx = prisma,
  userId,
}: {
  stepIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}) {
  if (stepIds.length === 0) {
    return [];
  }

  return tx.step.findMany({
    include: stepRowInclude(userId),
    where: { id: { in: [...stepIds] }, ...stepsPlayableBy(userId) },
  });
}

export async function findPlayableStepRow({ stepId, userId }: { stepId: string; userId: string }) {
  const [row] = await findPlayableStepRows({ stepIds: [stepId], userId });
  return row ?? null;
}

/** For a lesson an organization gave: whoever calls checks that the person's own record is on this version. */
export function findGivenStepRow(stepId: string) {
  return prisma.step.findFirst({
    include: stepRowInclude(null),
    where: { id: stepId, staged: false },
  });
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
