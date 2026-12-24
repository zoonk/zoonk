import "server-only";
import { placeDocumentPoints } from "@zoonk/ai/tasks/teams/place-document-points";
import { translateCourseOutline } from "@zoonk/ai/tasks/teams/translate-course-outline";
import { prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { insertChapters } from "../../content-fixes/handlers/company-outline-rows";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { systemDb } from "../access/system-db";
import { readHouseWords } from "../company/house-words";
import { giveWhatWaited } from "../giving/give-what-waited";
import { type Brief, changeBrief, readBrief } from "../trainings/brief";
import {
  dropCourseTest,
  findCourseTest,
  makeCourseTest,
  placeCourseTest,
} from "../trainings/course-test";
import { type TeachableCourse, findTeachableCourse } from "../trainings/find-teachable-course";
import { lockTraining } from "../trainings/lock-training";
import { readLessonTexts } from "../trainings/points/lesson-text";
import { type PointCourse } from "../trainings/points/read-points";
import { publishWaitingLessons } from "../trainings/publish-waiting-lessons";
import { listWaitingLessons, openWaitingLessons } from "../writing/waiting-lessons";
import { findStaleLessons, readChangedAt } from "./find-stale-lessons";

type Run = { analytics?: ContentAnalytics; workflowRunId: string };
type Pair = Pick<Brief, "editedAt"> & { first: TeachableCourse; other: TeachableCourse };

async function findPair({
  courseId,
  organizationId,
  trainingId,
}: PointCourse): Promise<Pair | null> {
  const training = await systemDb(prisma, organizationId).teamsTraining.findFirst({
    include: { editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
    where: { id: trainingId },
  });

  const [firstId] = training?.editions.map((edition) => edition.courseId) ?? [];

  if (!firstId || firstId === courseId) {
    return null;
  }

  const [first, other] = await Promise.all(
    [firstId, courseId].map((id) => findTeachableCourse(prisma, { courseId: id, organizationId })),
  );

  return first && other ? { editedAt: readBrief(training?.brief).editedAt, first, other } : null;
}

/** Its questions are planned by code in each language, so nobody translates them. */
function listTaught({ lessons }: TeachableCourse) {
  return lessons.filter(({ isTest }) => !isTest);
}

/** One nobody named yet, or whose first language got or lost a lesson since. */
function needsNaming({ first, other }: Pick<Pair, "first" | "other">): boolean {
  return listTaught(first).length !== listTaught(other).length;
}

function toRun({ analytics, workflowRunId }: Run, organizationId: string) {
  return toContentAnalytics({
    analytics,
    scope: { ownerId: null, teamId: organizationId },
    workflowRunId,
  });
}

/**
 * Internal workflow bridge, one model call. When its lessons aren't the first one's anymore it's named whole again,
 * and whoever reads it gets the main language until it's written.
 */
export async function nameLanguage({
  course,
  ...run
}: Run & { course: PointCourse }): Promise<void> {
  const pair = await findPair(course);

  if (!pair || !needsNaming(pair)) {
    return;
  }

  const { courseId, organizationId } = course;
  const { first, other } = pair;
  const taught = listTaught(first);

  const [{ description }, lessons] = await Promise.all([
    prisma.course.findUniqueOrThrow({ where: { id: first.id } }),
    prisma.lesson.findMany({
      select: { canDo: true, description: true, id: true, title: true },
      where: { id: { in: taught.map(({ id }) => id) } },
    }),
  ]);

  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));

  const { data } = await translateCourseOutline({
    analytics: toRun(run, organizationId),
    description: description ?? first.title,
    houseWords: await readHouseWords(organizationId),
    language: other.language,
    lessons: taught.map(({ id, title }) => ({
      canDo: byId.get(id)?.canDo ?? title,
      description: byId.get(id)?.description ?? title,
      title,
    })),
    title: first.title,
  });

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM courses WHERE id = ${courseId}::uuid FOR NO KEY UPDATE`;
    const now = await findTeachableCourse(tx, { courseId, organizationId });

    if (!now || !needsNaming({ first, other: now })) {
      return;
    }

    await dropCourseTest(tx, course);
    await tx.courseChapter.deleteMany({ where: { courseId } });

    await systemDb(tx, organizationId).teamsEdition.updateMany({
      data: { readyAt: null },
      where: { courseId },
    });

    await insertChapters(tx, {
      chapters: [
        {
          description: data.description,
          id: crypto.randomUUID(),
          lessons: data.lessons.map((lesson) => ({
            ...lesson,
            id: crypto.randomUUID(),
            skillId: crypto.randomUUID(),
          })),
          title: data.title,
        },
      ],
      context: { fixId: run.workflowRunId, media: new Map(), now: new Date(), writer: "company" },
      courseId,
      home: {
        language: other.language,
        level: "beginner",
        organizationId,
        targetLanguage: null,
        visibility: "private",
      },
    });

    await tx.course.update({
      data: {
        description: data.description,
        normalizedTitle: normalizeString(data.title),
        outlineStatus: "completed",
        title: data.title,
      },
      where: { id: courseId },
    });
  });
}

async function addTest(course: PointCourse): Promise<void> {
  const pair = await findPair(course);

  if (
    pair?.first.lessons.some(({ isTest }) => isTest) &&
    !pair.other.lessons.some(({ isTest }) => isTest)
  ) {
    await prisma.$transaction(async (tx) => {
      await lockTraining(tx, course);

      if (!(await findCourseTest(tx, course))) {
        await makeCourseTest(tx, course);
      }

      await placeCourseTest(tx, course);
    });
  }
}

async function listStale(course: PointCourse) {
  const pair = await findPair(course);

  return pair
    ? findStaleLessons(prisma, {
        editedAt: pair.editedAt,
        first: pair.first.lessons,
        other: pair.other.lessons,
      })
    : [];
}

/** Internal workflow bridge: each stale lesson gets room for its new version, unless that's written already. */
export async function openStaleLessons(course: PointCourse): Promise<string[]> {
  await addTest(course);
  const { organizationId } = course;
  const stale = (await listStale(course)) ?? [];
  const lessonIds = stale.map(({ id }) => id);
  const waiting = await listWaitingLessons(prisma, { lessonIds, organizationId });
  const written = waiting.filter(({ isWritten }) => isWritten);

  const writtenAt = await readChangedAt(prisma, {
    editedAt: {},
    lessonIds: written.map(({ id }) => id),
  });

  const newest = new Map(written.map(({ id, lessonId }) => [lessonId, writtenAt.get(id)]));

  const missing = stale.filter(({ id, since }) => {
    const at = newest.get(id);
    return !at || at < since;
  });

  return prisma.$transaction((tx) =>
    openWaitingLessons(tx, { lessonIds: missing.map(({ id }) => id), organizationId }),
  );
}

/** What was left out in the first language stays out here. */
async function listTaughtRules({ organizationId, trainingId }: PointCourse) {
  return systemDb(prisma, organizationId).teamsPoint.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { key: true, words: true },
    where: { state: "taught", trainingId },
  });
}

/** Internal workflow bridge, one model call: the rules this language doesn't say, though the first one does. */
export async function findUntold({
  course,
  ...run
}: Run & { course: PointCourse }): Promise<string[]> {
  const { organizationId } = course;
  const [pair, rules] = await Promise.all([findPair(course), listTaughtRules(course)]);

  if (!pair || rules.length === 0) {
    return [];
  }

  const lessonIds = pair.other.lessons.map(({ id }) => id);
  const waiting = await listWaitingLessons(prisma, { lessonIds, organizationId });
  const newer = new Map(waiting.map(({ id, lessonId }) => [lessonId, id]));

  const { data } = await placeDocumentPoints({
    analytics: toRun(run, organizationId),
    language: pair.first.language,
    lessons: await readLessonTexts(
      prisma,
      lessonIds.map((id) => newer.get(id) ?? id),
    ),
    rules: rules.map(({ words }) => words),
  });

  return rules.flatMap(({ key }, index) => (data.points[index]?.state === "missing" ? [key] : []));
}

/**
 * Internal workflow bridge: goes to whoever reads the language when every lesson is written and says every
 * rule. With a rule missing it waits for somebody who speaks it to read it.
 */
export async function finishLanguage({
  course: { courseId, organizationId, trainingId },
  untold,
}: {
  course: PointCourse;
  untold: readonly string[];
}): Promise<void> {
  const course = await findTeachableCourse(prisma, { courseId, organizationId });

  if (!course) {
    return;
  }

  const waiting = await listWaitingLessons(prisma, {
    lessonIds: course.lessons.map(({ id }) => id),
    organizationId,
  });

  const isWhole =
    course.lessons.length > 0 &&
    course.lessons.every(({ isWritten }) => isWritten) &&
    waiting.every(({ isWritten }) => isWritten);

  const isReady = await prisma.$transaction(async (tx) => {
    const db = systemDb(tx, organizationId);
    const training = await lockTraining(tx, { organizationId, trainingId });

    await changeBrief(tx, {
      change: (brief) => ({ untold: { ...brief.untold, [course.language]: [...untold] } }),
      organizationId,
      trainingId,
    });

    if (!isWhole || untold.length > 0 || training?.state !== "ready") {
      return false;
    }

    const edition = training.editions.find((one) => one.courseId === courseId);

    if (!edition) {
      return false;
    }

    await publishWaitingLessons(tx, { edition, waiting });

    await db.teamsEdition.updateMany({
      data: { behindSince: null, readyAt: new Date() },
      where: { courseId, trainingId },
    });

    return true;
  });

  if (!isReady) {
    return;
  }

  const stale = await listStale({ courseId, organizationId, trainingId });

  // The first one changed again while this was written.
  if (stale === null || stale.length > 0) {
    await systemDb(prisma, organizationId).teamsEdition.updateMany({
      data: { behindSince: new Date() },
      where: { behindSince: null, courseId },
    });
  }

  await giveWhatWaited({ organizationId, trainingId });
}
