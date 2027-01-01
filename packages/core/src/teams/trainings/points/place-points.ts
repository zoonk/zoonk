import "server-only";
import { type PlacedPoint, placeDocumentPoints } from "@zoonk/ai/tasks/teams/place-document-points";
import { stillTeaches } from "@zoonk/ai/tasks/teams/quoted-words";
import { type TeamsPoint, type TransactionClient, asc, db, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../../library/generation/content-analytics";
import { matching } from "../../access/matching";
import { systemDb } from "../../access/system-db";
import { readWaitedLessonId } from "../../writing/waiting-lessons";
import { changeBrief, settleOwed } from "../brief";
import { findTeachableCourse } from "../find-teachable-course";
import { type LessonText, readNewestLessonTexts } from "./lesson-text";
import { toPlainWords } from "./plain-words";
import { type PointCourse } from "./read-points";
import { RULES_IN_A_CALL } from "./rules-in-a-call";

type Point = Pick<TeamsPoint, "id" | "words">;

export async function listPointsToPlace({
  organizationId,
  trainingId,
}: PointCourse): Promise<{ lots: Point[][]; startedAt: string }> {
  const startedAt = new Date().toISOString();

  const points = await systemDb(db, organizationId).query.teamsPoints.findMany({
    columns: { id: true, words: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { settledById: { isNull: true }, trainingId, words: { ne: "" } },
  });

  return { lots: chunk(points, RULES_IN_A_CALL), startedAt };
}

async function readPractice({ organizationId, trainingId }: PointCourse) {
  const training = await systemDb(db, organizationId).query.teamsTrainings.findFirst({
    where: { id: trainingId },
    with: { situation: true },
  });

  const situation = training?.situation;

  return situation ? { id: situation.id, text: toPlainWords(situation.page) } : null;
}

type CourseText = {
  language: string;
  lessons: LessonText[];
  practice: Awaited<ReturnType<typeof readPractice>>;
};

/** Every lesson's screens and the conversation people practice in it. */
async function readCourseText(course: PointCourse): Promise<CourseText> {
  const { courseId, organizationId } = course;
  const found = await findTeachableCourse(db, { courseId, organizationId });
  // A question about a rule doesn't teach it.
  const lessonIds = found?.lessons.flatMap(({ id, isTest }) => (isTest ? [] : [id])) ?? [];

  return {
    language: found?.language ?? "en",
    lessons: await readNewestLessonTexts(db, { lessonIds, organizationId }),
    practice: await readPractice(course),
  };
}

function toSaved(
  placed: PlacedPoint,
  { lessons, practice }: Pick<CourseText, "lessons" | "practice">,
) {
  if (placed.state === "practiced") {
    return {
      lessonId: null,
      situationId: practice?.id ?? null,
      state: "practiced",
      why: null,
    } as const;
  }

  const lessonId = placed.lesson === null ? undefined : lessons[placed.lesson]?.id;

  return placed.state === "taught"
    ? ({ lessonId, situationId: null, state: "taught", why: placed.words } as const)
    : // Close to no lesson, it stays with the one it was given to, whose writer is held to it.
      ({ lessonId, situationId: null, state: "open", why: placed.why } as const);
}

/**
 * Internal workflow bridge, one model call. Whatever somebody settled meanwhile stays as they said. Whether any of it
 * was kept.
 */
export async function placePoints({
  analytics,
  course,
  points,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  course: PointCourse;
  points: readonly Point[];
  workflowRunId: string;
}): Promise<boolean> {
  const { organizationId } = course;
  const text = await readCourseText(course);

  const { data } = await placeDocumentPoints({
    analytics: toContentAnalytics({
      analytics,
      scope: { ownerId: null, teamId: organizationId },
      workflowRunId,
    }),
    language: text.language,
    lessons: text.lessons,
    practice: text.practice?.text,
    rules: points.map(({ words }) => words),
  });

  const saved = points.flatMap(({ id, words }, index) => {
    const placed = data.points[index];
    return placed ? [{ data: toSaved(placed, text), id, words }] : [];
  });

  return db.transaction(async (tx) => {
    const client = systemDb(tx, organizationId);

    const written = await Promise.all(
      saved.map(({ data: place, id, words }) =>
        client
          .update(tables.teamsPoints)
          .set(place)
          .where(matching.teamsPoints({ id, settledById: { isNull: true }, words })),
      ),
    );

    return written.some(({ rowCount }) => (rowCount ?? 0) > 0);
  });
}

/**
 * Internal workflow bridge, once every rule was looked for. What no model could judge opens, so a rule an earlier
 * version taught never counts for this one, and a person says what to do.
 */
export async function endCheck({
  organizationId,
  startedAt,
  trainingId,
  unjudged,
}: PointCourse & { startedAt: string; unjudged: readonly Point[] }): Promise<void> {
  await db.transaction(async (tx) => {
    await changeBrief(tx, {
      change: ({ owed }) => ({ owed: { ...owed, check: settleOwed(owed.check, startedAt) } }),
      organizationId,
      trainingId,
    });

    await systemDb(tx, organizationId)
      .update(tables.teamsPoints)
      .set({ situationId: null, state: "open", why: null })
      .where(
        matching.teamsPoints({
          id: { in: unjudged.map(({ id }) => id) },
          settledById: { isNull: true },
        }),
      );
  });
}

/** A rule hangs from the lesson people have, whichever of its versions was changed. */
async function listTaughtLessons(
  tx: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<string[]> {
  const changed = await tx.query.lessons.findMany({
    columns: { id: true, identityKey: true },
    where: { id: { in: [...lessonIds] } },
  });

  return changed.map(
    ({ id, identityKey }) => readWaitedLessonId({ identityKey, organizationId }) ?? id,
  );
}

/**
 * The words kept as the proof that a lesson teaches a rule are looked for again, and a rule whose words went
 * opens. A person's own word stays.
 */
export async function reopenUntaughtPoints(
  tx: TransactionClient,
  { organizationId, ...changed }: { lessonIds: readonly string[]; organizationId: string },
): Promise<void> {
  const client = systemDb(tx, organizationId);
  const lessonIds = await listTaughtLessons(tx, { ...changed, organizationId });

  const taught = await client.query.teamsPoints.findMany({
    where: { lessonId: { in: [...lessonIds] }, settledById: { isNull: true }, state: "taught" },
  });

  if (taught.length === 0) {
    return;
  }

  const texts = await readNewestLessonTexts(tx, { lessonIds, organizationId });
  const byId = new Map(texts.map(({ id, text, title }) => [id, `${title}\n${text}`]));

  const untaught = taught.filter(({ lessonId, why }) => {
    const page = byId.get(lessonId ?? "") ?? "";
    return !stillTeaches({ page, words: why ?? "" });
  });

  await client
    .update(tables.teamsPoints)
    .set({ state: "open", why: null })
    .where(matching.teamsPoints({ id: { in: untaught.map(({ id }) => id) } }));
}
