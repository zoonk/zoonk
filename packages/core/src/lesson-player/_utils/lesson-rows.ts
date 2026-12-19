import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { citedSourceSelect } from "../../library/sources/source-citation";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { type loadProgressRuns } from "./lesson-runs";
import { practiceAnswers } from "./practice-answers";
import { readPlaces } from "./saved-place";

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

export async function findOpenedVersion({
  lessonId,
  since,
  stepIds = [],
  userId,
}: {
  lessonId: string;
  since?: Date;
  stepIds?: readonly string[];
  userId: string;
}): Promise<number | null> {
  const opened =
    stepIds.length > 0
      ? await prisma.step.findFirst({
          select: { version: true },
          where: { id: { in: [...stepIds] }, lessonId, staged: false },
        })
      : await prisma.attempt
          .findFirst({
            orderBy: { answeredAt: "desc" },
            select: { step: { select: { version: true } } },
            where: {
              ...NOT_MISTAKE_PRACTICE,
              answeredAt: { gte: since },
              step: { lessonId, staged: false },
              userId,
            },
          })
          .then((attempt) => attempt?.step ?? null);

  return opened?.version ?? null;
}

/** Includes replaced screens for already-open runs; recording still requires an open run of a published lesson. */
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

export async function findProgressVersion({
  lessonId,
  runs,
  userId,
}: {
  lessonId: string;
  runs: Awaited<ReturnType<typeof loadProgressRuns>>;
  userId: string;
}) {
  const since = runs[0]?.startedAt;

  if (!since) {
    return null;
  }

  const completed = practiceAnswers(runs).at(-1);
  const place = readPlaces(runs).findLast((item) => item.view);
  const stepId = completed?.stepId ?? place?.stepId;

  return (
    (await findOpenedVersion({ lessonId, since, userId })) ??
    (stepId ? findOpenedVersion({ lessonId, stepIds: [stepId], userId }) : null)
  );
}
