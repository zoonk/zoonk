import "server-only";
import { type Filter, type TransactionClient, asc, db, type tables } from "@zoonk/db";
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
  with: {
    mediaAsset: true,
    optionPictures: { with: { mediaAsset: true } },
    source: {
      columns: { ...citedSourceSelect.columns, kind: true, mimeType: true, visibility: true },
    },
  },
} as const;

export function ownExplanationItems(userId: string | null) {
  return {
    columns: { id: true },
    limit: 1,
    orderBy: { id: "asc" as const },
    where: userId ? { plan: { goal: { kind: "explain" as const, userId } } } : { id: { in: [] } },
  };
}

export function isOwnExplanation(lesson: { planItems: readonly unknown[] }): boolean {
  return lesson.planItems.length > 0;
}

export function startableLessonWhere(userId: string | null) {
  return {
    contentStatus: "completed",
    steps: CURRENT_STEPS,
    ...libraryRowsVisibleTo(userId),
  } satisfies Filter<"lessons">;
}

/** A lesson that isn't written yet opens too: opening it is what writes it. */
export function openableLessonWhere(userId: string | null) {
  return {
    AND: [
      libraryRowsVisibleTo(userId),
      {
        OR: [
          startableLessonWhere(userId),
          { contentStatus: { ne: "completed" as const }, setAsideAt: { isNull: true as const } },
        ],
      },
    ],
  } satisfies Filter<"lessons">;
}

export function findStartableLesson({ lessonId, userId }: { lessonId: string; userId: string }) {
  return db.query.lessons
    .findFirst({
      columns: { homeChapterId: true, id: true, title: true },
      where: { ...startableLessonWhere(userId), id: lessonId },
      with: {
        planItems: ownExplanationItems(userId),
        steps: { columns: { id: true }, where: CURRENT_STEPS },
      },
    })
    .then((row) => row ?? null);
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

  return db.query.lessons
    .findFirst({
      columns: {
        id: true,
        identityKey: true,
        language: true,
        sentenceOrdersAttempts: true,
        targetLanguage: true,
      },
      where: query.where,
      with: {
        planItems: ownExplanationItems(userId),
        skills: {
          columns: { skillId: true },
          orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
        },
        steps: {
          ...query.steps,
          columns: { marks: false, stagedItem: false },
          with: { mediaAsset: true },
        },
      },
    })
    .then((row) => row ?? null);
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

  return db.query.lessons
    .findFirst({
      columns: { spec: false, summary: false },
      where: query.where,
      with: {
        planItems: ownExplanationItems(userId),
        skills: { columns: { skillId: true } },
        steps: { ...query.steps, ...playableStepInclude },
      },
    })
    .then((row) => row ?? null);
}

/** The version of the learner's newest answer since `since`, else of the screens `stepIds` name (newest first). */
export async function findOpenedVersion({
  client = db,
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
    ? await client.query.attempts.findFirst({
        columns: {},
        orderBy: { answeredAt: "desc" },
        where: {
          ...NOT_MISTAKE_PRACTICE,
          answeredAt: { gte: since },
          step: { lessonId, staged: false },
          userId,
        },
        with: { step: { columns: { version: true } } },
      })
    : null;

  if (answered?.step || stepIds.length === 0) {
    return answered?.step?.version ?? null;
  }

  const named = await client.query.steps.findFirst({
    columns: { version: true },
    orderBy: { version: "desc" },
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

function stepRelations(userId: string | null) {
  return {
    ...playableStepInclude.with,
    lesson: {
      columns: {
        id: true,
        language: true,
        level: true,
        sentenceOrdersAttempts: true,
        targetLanguage: true,
      },
      with: {
        planItems: ownExplanationItems(userId),
        skills: {
          columns: { skillId: true },
          orderBy: (row: Pick<typeof tables.lessonSkills, "createdAt" | "skillId">) => [
            asc(row.createdAt),
            asc(row.skillId),
          ],
        },
      },
    },
  } as const;
}

/** Recording still requires an open run of a published lesson. */
export async function findPlayableStepRows({
  stepIds,
  tx = db,
  userId,
}: {
  stepIds: readonly string[];
  tx?: TransactionClient;
  userId: string;
}) {
  if (stepIds.length === 0) {
    return [];
  }

  return tx.query.steps.findMany({
    where: { id: { in: [...stepIds] }, ...stepsPlayableBy(userId) },
    with: stepRelations(userId),
  });
}

export async function findPlayableStepRow({ stepId, userId }: { stepId: string; userId: string }) {
  const [row] = await findPlayableStepRows({ stepIds: [stepId], userId });
  return row ?? null;
}

/** For a lesson an organization gave: whoever calls checks that the person's own record is on this version. */
export function findGivenStepRow(stepId: string) {
  return db.query.steps
    .findFirst({ where: { id: stepId, staged: false }, with: stepRelations(null) })
    .then((row) => row ?? null);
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
