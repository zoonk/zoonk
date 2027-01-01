import "server-only";
import {
  type TeamsEdition,
  type TransactionClient,
  asc,
  desc,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { getCourseTestKey } from "../../library/lessons/course-test/course-test-identity";
import {
  type TestedLesson,
  planCourseTest,
} from "../../library/lessons/course-test/course-test-spec";
import { placeChapterLessonsInTransaction } from "../../library/lessons/place-chapter-lessons";
import { type Requirement } from "../../requirements/requirement-contract";
import { systemDb } from "../access/system-db";
import { OPENS } from "../lessons/_utils/set-aside";
import { listLawLessons, readTestWords } from "../required/_utils/law-lessons";
import { type TeachableCourse, findTeachableCourse } from "./find-teachable-course";

type OfCourse = { courseId: string; organizationId: string };
type OwnEdition = Pick<TeamsEdition, "courseId" | "organizationId" | "trainingId">;

/** The outline is code's; whoever writes the questions names themselves on them. */
const FROM_LESSONS = { model: "code", promptVersion: "course-test", runId: "course-test" };

export async function findCourseTest(
  tx: TransactionClient,
  { courseId, organizationId }: OfCourse,
): Promise<{ id: string; isPlaced: boolean; isWritten: boolean; title: string } | null> {
  const test = await tx.query.lessons.findFirst({
    columns: { contentStatus: true, id: true, title: true },
    where: { identityKey: getCourseTestKey({ id: courseId, organizationId }), organizationId },
    with: {
      chapters: {
        columns: { chapterId: true },
        limit: 1,
        orderBy: (row) => [asc(row.chapterId), asc(row.lessonId)],
      },
    },
  });

  return test
    ? {
        id: test.id,
        isPlaced: test.chapters.length > 0,
        isWritten: test.contentStatus === "completed",
        title: test.title,
      }
    : null;
}

/** Nobody can take it, and whoever began the course still has to pass it, so it's written again in its place. */
async function findSetAsideTest(tx: TransactionClient, { courseId, organizationId }: OfCourse) {
  return tx.query.lessons.findFirst({
    columns: { id: true },
    where: {
      NOT: OPENS,
      identityKey: getCourseTestKey({ id: courseId, organizationId }),
      organizationId,
    },
  });
}

/** Whoever began a course with an earlier test finishes it, so it only gives its name up. */
async function renameTest(tx: TransactionClient, { courseId, organizationId }: OfCourse) {
  const earlier = await findCourseTest(tx, { courseId, organizationId });

  if (earlier) {
    foundRow(
      await tx
        .update(tables.lessons)
        .set({ identityKey: getCourseTestKey({ id: earlier.id, organizationId }) })
        .where(eq(tables.lessons.id, earlier.id))
        .returning({ id: tables.lessons.id }),
    );
  }
}

function findLessonsWithSkill(tx: TransactionClient, lessonIds: readonly string[]) {
  return tx.query.lessons.findMany({
    where: { id: { in: [...lessonIds] } },
    with: {
      skills: {
        limit: 1,
        orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
        with: { skill: true },
      },
    },
  });
}

type LessonWithSkill = Awaited<ReturnType<typeof findLessonsWithSkill>>[number];

/** In the course's order. */
async function findTested(
  tx: TransactionClient,
  lessons: readonly { id: string }[],
): Promise<LessonWithSkill[]> {
  const rows = await findLessonsWithSkill(
    tx,
    lessons.map(({ id }) => id),
  );

  const byId = new Map(rows.map((row) => [row.id, row]));
  return lessons.flatMap(({ id }) => byId.get(id) ?? []);
}

function toTested(
  { canDo, description, skills, title }: LessonWithSkill,
  rules: readonly string[],
): TestedLesson {
  return {
    canDo: canDo ?? description,
    description,
    rules,
    skill: skills[0]?.skill.name ?? title,
    title,
  };
}

async function readTested(
  tx: TransactionClient,
  { course, edition }: { course: TeachableCourse; edition: OwnEdition },
) {
  const [rows, points] = [
    await findTested(
      tx,
      course.lessons.filter(({ isTest }) => !isTest),
    ),
    await systemDb(tx, edition.organizationId).query.teamsPoints.findMany({
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { state: "taught", trainingId: edition.trainingId },
    }),
  ];

  return rows.map((row) => ({
    row,
    skillId: row.skills[0]?.skill.id,
    tested: toTested(
      row,
      points.flatMap(({ lessonId, words }) => (lessonId === row.id && words ? [words] : [])),
    ),
  }));
}

/**
 * A lesson in no chapter: nobody is asked it before somebody places it. Null for a course with nothing to ask
 * about.
 */
export async function makeCourseTest(
  tx: TransactionClient,
  edition: OwnEdition,
): Promise<string | null> {
  const { courseId, organizationId } = edition;
  const course = await findTeachableCourse(tx, { courseId, organizationId });
  const tested = course?.isOwn ? await readTested(tx, { course, edition }) : [];
  const last = tested.at(-1)?.row;

  if (!course || !last) {
    return null;
  }

  const { about, title } = readTestWords(course.language);

  const spec = planCourseTest({ about, lessons: tested.map((one) => one.tested), title });
  const setAside = await findSetAsideTest(tx, { courseId, organizationId });

  if (setAside) {
    await tx
      .update(tables.lessons)
      .set({ estimatedMinutes: spec.estimatedMinutes, spec, specStatus: "completed" })
      .where(eq(tables.lessons.id, setAside.id));

    return setAside.id;
  }

  await renameTest(tx, { courseId, organizationId });

  const { id } = foundRow(
    await tx
      .insert(tables.lessons)
      .values({
        ...FROM_LESSONS,
        canDo: about,
        description: about,
        estimatedMinutes: spec.estimatedMinutes,
        homeChapterId: last.homeChapterId,
        identityKey: getCourseTestKey({ id: courseId, organizationId }),
        language: course.language,
        level: last.level,
        normalizedTitle: normalizeString(title),
        organizationId,
        slug: `${toSlug(title) || "test"}-${crypto.randomUUID()}`,
        spec,
        specStatus: "completed",
        title,
        visibility: "private",
      })
      .returning(),
  );

  const rows = [...new Set(tested.flatMap(({ skillId }) => skillId ?? []))].map((skillId) => ({
    lessonId: id,
    skillId,
  }));

  if (rows.length > 0) {
    await tx.insert(tables.lessonSkills).values(rows);
  }

  return id;
}

/**
 * The last lesson of a law's course of ours is in its outline from the start, so only its questions are planned: each
 * turns on another line of the law its lesson covers.
 */
export async function planLawTest(
  tx: TransactionClient,
  { card, course }: { card: Requirement; course: TeachableCourse },
): Promise<void> {
  const test = course.lessons.find(({ isTest }) => isTest);
  const lessons = course.lessons.filter(({ isTest }) => !isTest);
  const outline = listLawLessons({ card, language: course.language });
  const rows = await findTested(tx, lessons);

  if (!test) {
    return;
  }

  const { about, title } = readTestWords(course.language);

  const spec = planCourseTest({
    about,
    lessons: rows.map((one, place) => toTested(one, outline[place]?.lines ?? [])),
    title,
  });

  await tx
    .update(tables.lessons)
    .set({ estimatedMinutes: spec.estimatedMinutes, spec, specStatus: "completed" })
    .where(eq(tables.lessons.id, test.id));
}

async function unplaceCourseTest(
  tx: TransactionClient,
  { courseId, organizationId }: OfCourse,
): Promise<void> {
  const course = await findTeachableCourse(tx, { courseId, organizationId });
  const tests = course?.lessons.filter(({ isTest }) => isTest) ?? [];

  await tx
    .delete(tables.chapterLessons)
    .where(
      matching.chapterLessons({
        chapter: { courses: { courseId } },
        lessonId: { in: tests.map(({ id }) => id) },
      }),
    );
}

export async function placeCourseTest(tx: TransactionClient, of: OfCourse): Promise<void> {
  const test = await findCourseTest(tx, of);

  if (!test || test.isPlaced) {
    return;
  }

  await unplaceCourseTest(tx, of);

  const chapter = foundRow(
    await tx.query.courseChapters.findFirst({
      orderBy: (row) => [desc(row.level), desc(row.position)],
      where: { courseId: of.courseId },
      with: { chapter: { with: { lessons: { orderBy: { position: "asc" } } } } },
    }),
  );

  await placeChapterLessonsInTransaction(tx, {
    chapterId: chapter.chapterId,
    lessonIds: [...chapter.chapter.lessons.map(({ lessonId }) => lessonId), test.id],
  });
}

export async function dropCourseTest(tx: TransactionClient, of: OfCourse): Promise<void> {
  await unplaceCourseTest(tx, of);
  await renameTest(tx, of);
}
