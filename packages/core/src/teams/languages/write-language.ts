import "server-only";
import { placeDocumentPoints } from "@zoonk/ai/tasks/teams/place-document-points";
import { translateCourseOutline } from "@zoonk/ai/tasks/teams/translate-course-outline";
import { asc, db, eq, foundRow, sql, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { inTurn } from "../../_utils/in-turn";
import { insertChapters } from "../../content-fixes/handlers/company-outline-rows";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { readHouseWords } from "../company/house-words";
import { giveWhatWaited } from "../giving/give-what-waited";
import { type Brief, changeBrief } from "../trainings/brief";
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
  type SaidLesson,
  findLanguagePair,
  isWhole,
  lacksTest,
  listSaidLessons,
  listTaught,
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
 * and whoever reads it gets the main language until it's written. Whether it has its names.
 */
export async function nameLanguage({
  course,
  ...run
}: Run & { course: PointCourse }): Promise<boolean> {
  const pair = await findLanguagePair(db, course);

  if (!pair || !needsNaming(pair)) {
    return pair !== null;
  }

  const { courseId, organizationId } = course;
  const { first, other } = pair;
  const taught = listTaught(first);

  const [{ description }, lessons] = await Promise.all([
    db.query.courses.findFirst({ where: { id: first.id } }).then(foundRow),
    db.query.lessons.findMany({
      columns: { canDo: true, description: true, iconId: true, id: true, title: true },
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

  const named = data.lessons.map((lesson, place) => ({
    iconId: byId.get(taught[place]?.id ?? "")?.iconId ?? null,
    row: { ...lesson, id: crypto.randomUUID(), skillId: crypto.randomUUID() },
  }));

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT 1 FROM courses WHERE id = ${courseId}::uuid FOR NO KEY UPDATE`);
    const now = await findTeachableCourse(tx, { courseId, organizationId });

    if (!now || !needsNaming({ first, other: now })) {
      return false;
    }

    await dropCourseTest(tx, course);
    await tx.delete(tables.courseChapters).where(eq(tables.courseChapters.courseId, courseId));

    await systemDb(tx, organizationId)
      .update(tables.teamsEditions)
      .set({ readyAt: null })
      .where(eq(tables.teamsEditions.courseId, courseId));

    await insertChapters(tx, {
      chapters: [
        {
          description: data.description,
          id: crypto.randomUUID(),
          lessons: named.map(({ row }) => row),
          title: data.title,
        },
      ],
      context: {
        copies: new Map(),
        fixId: run.workflowRunId,
        media: new Map(),
        now: new Date(),
        writer: "company",
      },
      courseId,
      home: {
        language: other.language,
        level: "beginner",
        organizationId,
        targetLanguage: null,
        visibility: "private",
      },
    });

    // The same lesson has the same picture in every language.
    await inTurn(named, async ({ iconId, row }) => {
      await tx.update(tables.lessons).set({ iconId }).where(eq(tables.lessons.id, row.id));
    });

    foundRow(
      await tx
        .update(tables.courses)
        .set({
          description: data.description,
          normalizedTitle: normalizeString(data.title),
          outlineStatus: "completed",
          title: data.title,
        })
        .where(eq(tables.courses.id, courseId))
        .returning({ id: tables.courses.id }),
    );

    return true;
  });
}

/**
 * Internal workflow bridge: a test it doesn't have gets its place, and each lesson that has to be written again gets
 * room for its new version.
 */
export async function openStaleLessons(course: PointCourse): Promise<string[]> {
  return db.transaction(async (tx) => {
    await lockTraining(tx, course);
    const pair = await findLanguagePair(tx, course);

    if (pair && lacksTest(pair)) {
      if (!(await findCourseTest(tx, course))) {
        await makeCourseTest(tx, course);
      }

      await placeCourseTest(tx, course);
    }

    // The first one can get another lesson while this is named.
    const lessons = pair && !needsNaming(pair) ? await listSaidLessons(tx, pair) : [];

    return openWaitingLessons(tx, {
      lessonIds: lessons.flatMap(({ id, isToWrite, isWritten }) =>
        isToWrite && isWritten ? [id] : [],
      ),
      organizationId: course.organizationId,
    });
  });
}

/**
 * The rules of the lessons it says again. One whose new version waits for a yes in the first language is looked for
 * after that yes, and what was left out there stays out here.
 */
async function listRulesToFind(
  pair: LanguagePair,
  { asked, trainingId }: { asked: readonly SaidLesson[]; trainingId: string },
) {
  const { first, organizationId } = pair;

  const waiting = await listWaitingLessons(db, {
    lessonIds: listTaught(first).map(({ id }) => id),
    organizationId,
  });

  const unapproved = new Set(waiting.map(({ lessonId }) => lessonId));

  return systemDb(db, organizationId).query.teamsPoints.findMany({
    columns: { key: true, lessonId: true, words: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: {
      lessonId: { in: asked.flatMap(({ firstId }) => (unapproved.has(firstId) ? [] : [firstId])) },
      state: "taught",
      trainingId,
    },
  });
}

/**
 * Internal workflow bridge, one model call: the rules each lesson lost on the way, by the lesson. Only of what was
 * just written: a lesson people have had its look, or somebody's yes. None while one of them isn't there.
 */
export async function findUntold({
  course,
  ...run
}: Run & { course: PointCourse }): Promise<Record<string, string[]>> {
  const { organizationId, trainingId } = course;
  const pair = await findLanguagePair(db, course);
  const lessons = pair && !needsNaming(pair) ? await listSaidLessons(db, pair) : [];

  if (!pair || lessons.length === 0 || !isWhole(pair, lessons)) {
    return {};
  }

  const asked = lessons.filter(({ version }) => version !== null || !pair.isGiven);
  const rules = await listRulesToFind(pair, { asked, trainingId });

  if (rules.length === 0) {
    return Object.fromEntries(asked.map(({ id }) => [id, []]));
  }

  const { data } = await placeDocumentPoints({
    analytics: toRun(run, organizationId),
    language: pair.first.language,
    // A question about a rule doesn't teach it.
    lessons: await readNewestLessonTexts(db, {
      lessonIds: lessons.map(({ id }) => id),
      organizationId,
    }),
    rules: rules.map(({ words }) => words),
  });

  const missing = rules.filter((_, index) => data.points[index]?.state === "missing");

  return Object.fromEntries(
    asked.map(({ firstId, id }) => [
      id,
      missing.flatMap(({ key, lessonId }) => (lessonId === firstId ? [key] : [])),
    ]),
  );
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
 * Internal workflow bridge: goes to whoever reads the language when every lesson is written and says every rule. With
 * one lost it waits for somebody who speaks it to say yes, or for another try.
 */
export async function finishLanguage({
  course,
  untold,
}: {
  course: PointCourse;
  untold: Readonly<Record<string, string[]>>;
}): Promise<void> {
  const { courseId, organizationId, trainingId } = course;

  const isReady = await db.transaction(async (tx) => {
    const training = await lockTraining(tx, course);
    const edition = training?.editions.find((one) => one.courseId === courseId);

    await changeBrief(tx, {
      change: (brief) => ({ untold: { ...brief.untold, ...untold } }),
      organizationId,
      trainingId,
    });

    const pair = await findLanguagePair(tx, course);

    if (!edition || !pair) {
      return false;
    }

    const lessons = await listSaidLessons(tx, pair);

    const saysAll =
      training?.state === "ready" &&
      isWhole(pair, lessons) &&
      lessons.every(({ lost }) => lost.length === 0);

    if (saysAll) {
      const waiting = lessons.flatMap(({ version }) => version ?? []);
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

    await systemDb(tx, organizationId)
      .update(tables.teamsEditions)
      .set({ behindSince: isBehind ? now : null, ...(saysAll && { readyAt: now }) })
      .where(matching.teamsEditions({ courseId, trainingId }));

    return saysAll;
  });

  if (isReady) {
    await giveWhatWaited({ organizationId, trainingId });
  }
}
