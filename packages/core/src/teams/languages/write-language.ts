import "server-only";
import { placeDocumentPoints } from "@zoonk/ai/tasks/teams/place-document-points";
import { translateCourseOutline } from "@zoonk/ai/tasks/teams/translate-course-outline";
import { type TransactionClient, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { insertChapters } from "../../content-fixes/handlers/company-outline-rows";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { systemDb } from "../access/system-db";
import { readHouseWords } from "../company/house-words";
import { giveWhatWaited } from "../giving/give-what-waited";
import { type Brief, changeBrief, dateLessons } from "../trainings/brief";
import {
  dropCourseTest,
  findCourseTest,
  makeCourseTest,
  placeCourseTest,
} from "../trainings/course-test";
import { findTeachableCourse } from "../trainings/find-teachable-course";
import { lockTraining } from "../trainings/lock-training";
import { readNewestLessonTexts } from "../trainings/points/lesson-text";
import { type PointCourse } from "../trainings/points/read-points";
import { publishWaitingLessons } from "../trainings/publish-waiting-lessons";
import {
  type WaitingLesson,
  listWaitingLessons,
  openWaitingLessons,
} from "../writing/waiting-lessons";
import {
  type LanguagePair,
  findLanguagePair,
  lacksTest,
  listTaught,
  listToWriteAgain,
  needsNaming,
  readLanguageGap,
} from "./language-pair";

type Run = { analytics?: ContentAnalytics; workflowRunId: string };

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
  const pair = await findLanguagePair(prisma, course);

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

/**
 * Internal workflow bridge: a test it doesn't have gets its place, and each lesson that says something older gets room
 * for its new version.
 */
export async function openStaleLessons(course: PointCourse): Promise<string[]> {
  return prisma.$transaction(async (tx) => {
    await lockTraining(tx, course);
    const pair = await findLanguagePair(tx, course);

    if (pair && lacksTest(pair)) {
      if (!(await findCourseTest(tx, course))) {
        await makeCourseTest(tx, course);
      }

      await placeCourseTest(tx, course);
    }

    return openWaitingLessons(tx, {
      lessonIds: pair && !needsNaming(pair) ? await listToWriteAgain(tx, pair) : [],
      organizationId: course.organizationId,
    });
  });
}

/** What was left out in the first language stays out here. */
async function listTaughtRules({ organizationId, trainingId }: PointCourse) {
  return systemDb(prisma, organizationId).teamsPoint.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { key: true, words: true },
    where: { state: "taught", trainingId },
  });
}

/** `isWhole` once every lesson is written, and every new version that waits. */
async function readVersions(
  tx: TransactionClient,
  { organizationId, other: { lessons } }: LanguagePair,
): Promise<{ isWhole: boolean; waiting: WaitingLesson[] }> {
  const waiting = await listWaitingLessons(tx, {
    lessonIds: lessons.map(({ id }) => id),
    organizationId,
  });

  const isWhole =
    lessons.length > 0 && [...lessons, ...waiting].every(({ isWritten }) => isWritten);

  return { isWhole, waiting };
}

/**
 * Internal workflow bridge, one model call: the rules this language doesn't say, though the first one does. Nothing
 * is called lost while a lesson isn't there, and a question about a rule doesn't teach it.
 */
export async function findUntold({
  course,
  ...run
}: Run & { course: PointCourse }): Promise<string[]> {
  const { organizationId } = course;

  const [pair, rules] = await Promise.all([
    findLanguagePair(prisma, course),
    listTaughtRules(course),
  ]);

  if (!pair || rules.length === 0) {
    return [];
  }

  const { isWhole } = await readVersions(prisma, pair);

  if (!isWhole) {
    return [];
  }

  const { data } = await placeDocumentPoints({
    analytics: toRun(run, organizationId),
    language: pair.first.language,
    lessons: await readNewestLessonTexts(prisma, {
      lessonIds: listTaught(pair.other).map(({ id }) => id),
      organizationId,
    }),
    rules: rules.map(({ words }) => words),
  });

  return rules.flatMap(({ key }, index) => (data.points[index]?.state === "missing" ? [key] : []));
}

/** The lessons, or their new versions, that lost one of these rules on the way. */
async function listLosing(
  tx: TransactionClient,
  {
    pair,
    trainingId,
    untold,
    waiting,
  }: {
    pair: LanguagePair;
    trainingId: string;
    untold: readonly string[];
    waiting: readonly WaitingLesson[];
  },
): Promise<string[]> {
  const lost = await systemDb(tx, pair.organizationId).teamsPoint.findMany({
    select: { lessonId: true },
    where: { key: { in: [...untold] }, trainingId },
  });

  const teaching = new Set(lost.map(({ lessonId }) => lessonId));
  const versionOf = new Map(waiting.map(({ id, lessonId }) => [lessonId, id]));
  const theirs = listTaught(pair.other);

  return listTaught(pair.first).flatMap(({ id: firstId }, place) => {
    const id = theirs[place]?.id;
    return id && teaching.has(firstId) ? [versionOf.get(id) ?? id] : [];
  });
}

/** A version that took its lesson's place keeps the day its writer read the first language. */
function moveDates(
  { asOf }: Pick<Brief, "asOf">,
  versions: readonly Pick<WaitingLesson, "id" | "lessonId">[],
): Brief["asOf"] {
  const replaced = new Set(versions.flatMap(({ id, lessonId }) => [id, lessonId]));
  const kept = Object.entries(asOf).filter(([id]) => !replaced.has(id));

  const moved = versions.flatMap(({ id, lessonId }) =>
    asOf[id] ? [[lessonId, asOf[id]] as const] : [],
  );

  return Object.fromEntries([...kept, ...moved]);
}

/**
 * Internal workflow bridge: goes to whoever reads the language when every lesson is written and says every
 * rule. A lesson that lost one says nothing yet: somebody who speaks it corrects it, or has it written again.
 */
export async function finishLanguage({
  course,
  untold,
}: {
  course: PointCourse;
  untold: readonly string[];
}): Promise<void> {
  const { courseId, organizationId, trainingId } = course;

  const isReady = await prisma.$transaction(async (tx) => {
    const training = await lockTraining(tx, course);
    const edition = training?.editions.find((one) => one.courseId === courseId);
    const pair = await findLanguagePair(tx, course);

    if (!edition || !pair) {
      return false;
    }

    const { isWhole, waiting } = await readVersions(tx, pair);
    const losing = await listLosing(tx, { pair, trainingId, untold, waiting });

    await changeBrief(tx, {
      change: (brief) => ({
        asOf: dateLessons(brief, { at: new Date(0), lessonIds: losing }),
        untold: { ...brief.untold, [edition.language]: [...untold] },
      }),
      organizationId,
      trainingId,
    });

    const isReadyNow = isWhole && untold.length === 0 && training?.state === "ready";

    if (isReadyNow) {
      await publishWaitingLessons(tx, { edition, waiting });

      await changeBrief(tx, {
        change: (brief) => ({ asOf: moveDates(brief, waiting) }),
        organizationId,
        trainingId,
      });
    }

    // The first one can change again while this is written.
    const { isBehind } = await readLanguageGap(tx, course);
    const now = new Date();

    await systemDb(tx, organizationId).teamsEdition.updateMany({
      data: { behindSince: isBehind ? now : null, ...(isReadyNow && { readyAt: now }) },
      where: { courseId, trainingId },
    });

    return isReadyNow;
  });

  if (isReady) {
    await giveWhatWaited({ organizationId, trainingId });
  }
}
