import "server-only";
import { type Filter, type TransactionClient, and, prisma, related } from "@zoonk/db";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import {
  CURRENT_STEPS,
  stepsOfVersion,
  stepsPlayableBy,
} from "../../library/lessons/lesson-versions";
import { CITED_SOURCE } from "../../library/sources/source-citation";
import { NOT_MISTAKE_PRACTICE } from "../../mistakes/practice-answer";
import { type LessonPlace } from "../lesson-place-contract";

/** A screen with the pictures and the source it shows: `steps.with(playableStep)`. */
export const playableStep = prisma.orm.public.Step.fragment((steps) =>
  steps
    .include("mediaAsset")
    .include("optionPictures", (pictures) => pictures.include("mediaAsset"))
    .include("source", (source) =>
      source.select(...CITED_SOURCE, "kind", "mimeType", "visibility"),
    ),
);

export function isOwnExplanationItem(userId: string): Filter<"PlanItem"> {
  return (item) => item.plan.some((plan) => plan.goal.some({ kind: "explain", userId }));
}

export function isOwnExplanation(lesson: { planItems: readonly unknown[] }): boolean {
  return lesson.planItems.length > 0;
}

export function startableLessonWhere(userId: string | null): Filter<"Lesson"> {
  return (lesson) =>
    and(
      lesson.contentStatus.eq("completed"),
      lesson.steps.some(CURRENT_STEPS),
      libraryRowsVisibleTo(userId)(lesson),
    );
}

export function findStartableLesson({ lessonId, userId }: { lessonId: string; userId: string }) {
  return prisma.orm.public.Lesson.where({ id: lessonId })
    .where(startableLessonWhere(userId))
    .select("homeChapterId", "id", "title")
    .include("planItems", (items) =>
      items.where(isOwnExplanationItem(userId)).limit(1).select("id"),
    )
    .include("steps", (steps) => steps.where(CURRENT_STEPS).count())
    .first();
}

/** The current version only once it's published; a version named outright, whatever its lesson is now. */
function lessonVersion({
  lessonId,
  userId,
  version,
}: {
  lessonId: string;
  userId: string;
  version: number | null;
}): Filter<"Lesson"> {
  return (lesson) =>
    and(
      lesson.id.eq(lessonId),
      libraryRowsVisibleTo(userId)(lesson),
      ...(version === null ? [lesson.contentStatus.eq("completed")] : []),
    );
}

export async function findCompletionLesson({
  lessonId,
  userId,
  version,
}: Parameters<typeof lessonVersion>[0]) {
  return prisma.orm.public.Lesson.where(lessonVersion({ lessonId, userId, version }))
    .select("id", "identityKey", "language", "sentenceOrdersAttempts", "targetLanguage")
    .include("planItems", (items) =>
      items.where(isOwnExplanationItem(userId)).limit(1).select("id"),
    )
    .include("skills", (skills) =>
      skills.orderBy([(row) => row.createdAt.asc(), (row) => row.skillId.asc()]).select("skillId"),
    )
    .include("steps", (steps) =>
      steps
        .where(stepsOfVersion(version))
        .orderBy((step) => step.position.asc())
        .select(
          "content",
          "generatedAt",
          "id",
          "kind",
          "lessonId",
          "mediaAssetId",
          "pictureAvailableAt",
          "pictureRemovedAt",
          "position",
          "retiredAt",
          "sentenceId",
          "skillId",
          "wordId",
        )
        .include("mediaAsset"),
    )
    .first();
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
  return prisma.orm.public.Lesson.where(lessonVersion({ lessonId, userId, version }))
    .select(
      "id",
      "language",
      "level",
      "sentenceOrdersAttempts",
      "targetLanguage",
      "title",
      "visibility",
    )
    .include("planItems", (items) =>
      items.where(isOwnExplanationItem(userId)).limit(1).select("id"),
    )
    .include("skills", (skills) => skills.select("skillId"))
    .include("steps", (steps) =>
      steps
        .where(stepsOfVersion(version))
        .orderBy((step) => step.position.asc())
        .with(playableStep),
    )
    .first();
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
    ? await client.orm.public.Attempt.where({ userId })
        .where(NOT_MISTAKE_PRACTICE)
        .where((attempt) =>
          and(attempt.answeredAt.gte(since), attempt.step.some({ lessonId, staged: false })),
        )
        .orderBy((attempt) => attempt.answeredAt.desc())
        .select("id")
        .include("step", (step) => step.select("version"))
        .first()
    : null;

  if (answered?.step || stepIds.length === 0) {
    return answered?.step?.version ?? null;
  }

  const named = await client.orm.public.Step.where((step) =>
    and(step.id.in([...stepIds]), step.lessonId.eq(lessonId), step.staged.eq(false)),
  )
    .orderBy((step) => step.version.desc())
    .select("version")
    .first();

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

  const rows = await tx.orm.public.Step.where((step) => step.id.in([...stepIds]))
    .where(stepsPlayableBy(userId))
    .with(playableStep)
    .include("lesson", (lesson) =>
      lesson
        .select("id", "language", "level", "sentenceOrdersAttempts", "targetLanguage")
        .include("planItems", (items) =>
          items.where(isOwnExplanationItem(userId)).limit(1).select("id"),
        )
        .include("skills", (skills) =>
          skills
            .orderBy([(row) => row.createdAt.asc(), (row) => row.skillId.asc()])
            .select("skillId"),
        ),
    )
    .all();

  return rows.map((row) => ({ ...row, lesson: related(row.lesson) }));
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
