import "server-only";
import { askAboutCourse } from "@zoonk/ai/tasks/teams/ask-about-course";
import { readDocumentPoints } from "@zoonk/ai/tasks/teams/read-document-points";
import { type TransactionClient, prisma } from "@zoonk/db";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../../library/generation/content-analytics";
import { type SystemDb, systemDb } from "../../access/system-db";
import { changeBrief } from "../brief";
import { readTrainingNeed } from "../training-need";
import { type PointPage } from "./point-pages";
import { type FoundPoint, reconcilePoints, toPointKey } from "./reconcile-points";

type PointsRun = { analytics?: ContentAnalytics; workflowRunId: string };

export type PointCourse = { courseId: string; organizationId: string; trainingId: string };

/** The course our documents were picked for: the first language of a training, which the others follow. */
export async function findPointCourse(courseId: string): Promise<PointCourse | null> {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  const organizationId = course?.organizationId;

  if (!organizationId) {
    return null;
  }

  const edition = await systemDb(prisma, organizationId).teamsEdition.findFirst({
    where: { courseId },
  });

  return edition && { courseId, organizationId, trainingId: edition.trainingId };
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
  const { language, title } = await prisma.course.findUniqueOrThrow({ where: { id: courseId } });
  const need = await readTrainingNeed(prisma, { id: courseId, organizationId, title });
  return { language, need: need.summary };
}

/** Internal workflow bridge, one model call or two: every rule a few pages hold. */
export async function readPointBatch({
  batch,
  course,
  ...run
}: PointsRun & { batch: readonly PointPage[]; course: PointCourse }): Promise<FoundPoint[]> {
  const { need } = await findNeed(course);

  const { data } = await readDocumentPoints({
    analytics: toAnalytics({ ...run, organizationId: course.organizationId }),
    need,
    pages: batch.map(({ text, title }) => ({ text, title })),
  });

  return data.points.flatMap(({ isAboutNeed, page, words }) => {
    const from = batch[page];

    return from
      ? [{ isAboutNeed, page: from.page, sourceId: from.sourceId, textHash: from.textHash, words }]
      : [];
  });
}

/** A rule nobody taught yet just goes. One a lesson teaches opens, for somebody to say what to do with it. */
async function settleGone(db: SystemDb, ids: readonly string[]): Promise<void> {
  const gone = { id: { in: [...ids] } };

  await db.teamsPoint.deleteMany({ where: { ...gone, state: { notIn: ["practiced", "taught"] } } });

  const taught = await db.teamsPoint.findMany({ where: gone });

  await Promise.all(
    taught.map(({ earlierWords, id, words }) =>
      db.teamsPoint.updateMany({
        data: {
          earlierWords: earlierWords ?? words,
          settledById: null,
          state: "open",
          why: null,
          words: "",
        },
        where: { id },
      }),
    ),
  );
}

async function savePointsInWrite(
  tx: TransactionClient,
  {
    course: { organizationId, trainingId },
    found,
    isWhole,
    unchanged,
  }: {
    course: PointCourse;
    found: readonly FoundPoint[];
    isWhole: boolean;
    /** Pages that say what they said, so their rules stay as they are. */
    unchanged: readonly Pick<PointPage, "page" | "sourceId" | "textHash">[];
  },
): Promise<void> {
  const db = systemDb(tx, organizationId);

  await changeBrief(tx, {
    change: ({ aside }) => ({
      aside: [
        ...new Set([
          ...aside,
          ...found.filter((point) => !point.isAboutNeed).map((point) => toPointKey(point)),
        ]),
      ],
      readAt: isWhole ? new Date().toISOString() : null,
    }),
    organizationId,
    trainingId,
  });

  const known = await db.teamsPoint.findMany({ where: { sourceId: { not: null }, trainingId } });
  const same = new Map(unchanged.map((page) => [`${page.sourceId}:${page.textHash}`, page]));
  const onSamePage = known.filter((point) => same.has(`${point.sourceId}:${point.textHash}`));

  const { added, gone, kept, reworded } = reconcilePoints({
    found,
    known: known.filter((point) => !onSamePage.includes(point)),
  });

  // The same words can move to another page.
  const moved = onSamePage.flatMap(({ id, page, sourceId, textHash }) => {
    const now = same.get(`${sourceId}:${textHash}`);
    return now && now.page !== page ? [{ id, page: now.page, textHash }] : [];
  });

  await Promise.all([
    ...[...kept, ...moved].map(({ id, page, textHash }) =>
      db.teamsPoint.updateMany({ data: { page, textHash }, where: { id } }),
    ),
    ...reworded.map(({ earlierWords, id, page, textHash, words }) =>
      db.teamsPoint.updateMany({
        data: { earlierWords, page, settledById: null, state: "open", textHash, why: null, words },
        where: { id },
      }),
    ),
  ]);

  await settleGone(db, gone);

  await db.teamsPoint.createMany({
    data: added.map((point) => ({ ...point, trainingId })),
    skipDuplicates: true,
  });
}

/** Internal workflow bridge: what every lot of pages held, saved together. Saved again, it changes nothing. */
export async function savePoints(input: Parameters<typeof savePointsInWrite>[1]): Promise<void> {
  await prisma.$transaction((tx) => savePointsInWrite(tx, input));
}

/** Internal workflow bridge, one model call: at most two questions, asked once and only when rules were read. */
export async function askQuestions({
  course,
  ...run
}: PointsRun & { course: PointCourse }): Promise<void> {
  const { organizationId, trainingId } = course;

  const points = await systemDb(prisma, organizationId).teamsPoint.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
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

  await prisma.$transaction((tx) =>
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
