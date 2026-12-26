import "server-only";
import { askAboutCourse } from "@zoonk/ai/tasks/teams/ask-about-course";
import { readDocumentPoints } from "@zoonk/ai/tasks/teams/read-document-points";
import { type Filter, type TransactionClient, asc, db, eq, foundRow, tables } from "@zoonk/db";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../../library/generation/content-analytics";
import { matching } from "../../access/matching";
import { type SystemDb, systemDb } from "../../access/system-db";
import { changeBrief, settleOwed } from "../brief";
import { readTrainingNeed } from "../training-need";
import { type PointPage } from "./point-pages";
import { type FoundPoint, reconcilePoints, toPointKey } from "./reconcile-points";

type PointsRun = { analytics?: ContentAnalytics; workflowRunId: string };

export type PointCourse = { courseId: string; organizationId: string; trainingId: string };

export async function findPointCourse(courseId: string): Promise<PointCourse | null> {
  const course = await db.query.courses.findFirst({ where: { id: courseId } });
  const organizationId = course?.organizationId;

  if (!organizationId) {
    return null;
  }

  const edition = await systemDb(db, organizationId).query.teamsEditions.findFirst({
    where: { courseId },
  });

  return edition ? { courseId, organizationId, trainingId: edition.trainingId } : null;
}

function toAnalytics({
  analytics,
  organizationId,
  workflowRunId,
}: PointsRun & { organizationId: string }) {
  return toContentAnalytics({
    analytics,
    scope: { ownerId: null, teamId: organizationId },
    workflowRunId,
  });
}

async function findNeed({ courseId, organizationId }: PointCourse) {
  const { language, title } = foundRow(
    await db.query.courses.findFirst({ where: { id: courseId } }),
  );

  const need = await readTrainingNeed(db, { id: courseId, organizationId, title });
  return { language, need: need.summary };
}

/** Internal workflow bridge, one model call or two. */
export async function readPointBatch({
  batch,
  course,
  ...run
}: PointsRun & { batch: readonly PointPage[]; course: PointCourse }): Promise<FoundPoint[]> {
  const { need } = await findNeed(course);

  const { data } = await readDocumentPoints({
    analytics: toAnalytics({ ...run, organizationId: course.organizationId }),
    need,
    pages: batch.map(({ sourceId, text, title }) => ({ isTyped: sourceId === null, text, title })),
  });

  return data.points.flatMap(({ isAboutNeed, page, words }) => {
    const from = batch[page];

    return from
      ? [
          {
            // What somebody typed is the need itself.
            isAboutNeed: isAboutNeed || from.sourceId === null,
            page: from.page,
            sourceId: from.sourceId,
            textHash: from.textHash,
            words,
          },
        ]
      : [];
  });
}

/** Enough to know what a page is about, in a list. */
const OWN_WORDS = 300;

/** A page no model could read is one rule in its own words, which a person adds or leaves out. */
function toOwnWords({ page, sourceId, text, textHash }: PointPage): FoundPoint {
  const line = text.replaceAll(/\s+/gu, " ").trim();
  const start = line.slice(0, OWN_WORDS).replace(/\s\S*$/u, "");
  const words = line.length > OWN_WORDS ? `${start}…` : line;
  return { isAboutNeed: true, page, sourceId, textHash, words };
}

/** A rule nobody taught yet just goes. One a lesson teaches opens, for somebody to say what to do with it. */
async function settleGone(client: SystemDb, ids: readonly string[]): Promise<void> {
  const gone = { id: { in: [...ids] } } satisfies Filter<"teamsPoints">;

  await client
    .delete(tables.teamsPoints)
    .where(matching.teamsPoints({ ...gone, state: { notIn: ["practiced", "taught"] } }));

  const taught = await client.query.teamsPoints.findMany({ where: gone });

  await Promise.all(
    taught.map(({ earlierWords, id, words }) =>
      client
        .update(tables.teamsPoints)
        .set({
          earlierWords: earlierWords ?? words,
          settledById: null,
          state: "open",
          why: null,
          words: "",
        })
        .where(eq(tables.teamsPoints.id, id)),
    ),
  );
}

async function savePointsInWrite(
  tx: TransactionClient,
  {
    course: { organizationId, trainingId },
    found,
    startedAt,
    unchanged,
    unread,
  }: {
    course: PointCourse;
    found: readonly FoundPoint[];
    startedAt: string;
    unchanged: readonly Pick<PointPage, "page" | "sourceId" | "textHash">[];
    /** No model could. */
    unread: readonly PointPage[];
  },
): Promise<void> {
  const client = systemDb(tx, organizationId);

  await changeBrief(tx, {
    change: ({ aside, owed }) => ({
      aside: [
        ...new Set([
          ...aside,
          ...found.filter((point) => !point.isAboutNeed).map((point) => toPointKey(point)),
        ]),
      ],
      owed: { check: new Date().toISOString(), reading: settleOwed(owed.reading, startedAt) },
    }),
    organizationId,
    trainingId,
  });

  const known = await client.query.teamsPoints.findMany({
    where: { sourceId: { isNotNull: true }, trainingId },
  });

  const same = new Map(unchanged.map((page) => [`${page.sourceId}:${page.textHash}`, page]));
  const onSamePage = known.filter((point) => same.has(`${point.sourceId}:${point.textHash}`));
  const missed = new Map(unread.map((page) => [`${page.sourceId}:${page.page}`, page.textHash]));

  // Nobody knows whether the page still says these, so they stay on it.
  const stuck = known.flatMap((point) => {
    const textHash = missed.get(`${point.sourceId}:${point.page}`);
    return textHash && !onSamePage.includes(point) ? [{ ...point, textHash }] : [];
  });

  const settled = new Set([...onSamePage, ...stuck].map(({ id }) => id));
  const asked = unread.map((page) => toOwnWords(page));

  const { added, gone, kept, reworded } = reconcilePoints({
    found: [...found, ...asked],
    known: known.filter(({ id }) => !settled.has(id)),
  });

  const moved = onSamePage.flatMap(({ id, page, sourceId, textHash }) => {
    const now = same.get(`${sourceId}:${textHash}`);
    return now && now.page !== page ? [{ id, page: now.page, textHash }] : [];
  });

  await Promise.all([
    ...[...kept, ...moved, ...stuck].map(({ id, page, textHash }) =>
      client
        .update(tables.teamsPoints)
        .set({ page, textHash })
        .where(eq(tables.teamsPoints.id, id)),
    ),
    ...reworded.map(({ earlierWords, id, page, textHash, words }) =>
      client
        .update(tables.teamsPoints)
        .set({ earlierWords, page, settledById: null, state: "open", textHash, why: null, words })
        .where(eq(tables.teamsPoints.id, id)),
    ),
  ]);

  await settleGone(client, gone);

  // The page changed again below the words that stand for it, so what somebody said about it is asked again.
  await client
    .update(tables.teamsPoints)
    .set({ settledById: null, state: "open", why: null })
    .where(
      matching.teamsPoints({ key: { in: asked.map((point) => toPointKey(point)) }, trainingId }),
    );

  if (added.length > 0) {
    await client
      .insert(tables.teamsPoints)
      .values(added.map((point) => ({ ...point, trainingId })))
      .onConflictDoNothing();
  }
}

/** Internal workflow bridge: every lot of pages saved together. Saved again, it changes nothing. */
export async function savePoints(input: Parameters<typeof savePointsInWrite>[1]): Promise<void> {
  await db.transaction((tx) => savePointsInWrite(tx, input));
}

/** Internal workflow bridge, one model call: asked once and only when rules were read. */
export async function askQuestions({
  course,
  ...run
}: PointsRun & { course: PointCourse }): Promise<void> {
  const { organizationId, trainingId } = course;

  const points = await systemDb(db, organizationId).query.teamsPoints.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { trainingId },
  });

  if (points.length === 0) {
    return;
  }

  const { language, need } = await findNeed(course);

  const { data } = await askAboutCourse({
    analytics: toAnalytics({ ...run, organizationId }),
    language,
    need,
    rules: points.map(({ words }) => words),
  });

  await db.transaction((tx) =>
    changeBrief(tx, {
      change: ({ questions }) => ({
        questions:
          questions.length > 0
            ? questions
            : data.questions.map((asked) => ({
                ...asked,
                answer: null,
                answeredById: null,
                id: crypto.randomUUID(),
                noteId: null,
              })),
      }),
      organizationId,
      trainingId,
    }),
  );
}
