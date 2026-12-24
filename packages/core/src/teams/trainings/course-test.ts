import "server-only";
import { type TeamsEdition, type TransactionClient } from "@zoonk/db";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { getCourseTestKey } from "../../library/lessons/course-test/course-test-identity";
import { planCourseTest } from "../../library/lessons/course-test/course-test-spec";
import { placeChapterLessonsInTransaction } from "../../library/lessons/place-chapter-lessons";
import { systemDb } from "../access/system-db";
import { readTestWords } from "../required/_utils/law-lessons";
import { type TeachableCourse, findTeachableCourse } from "./find-teachable-course";

type OfCourse = { courseId: string; organizationId: string };
type OwnEdition = Pick<TeamsEdition, "courseId" | "organizationId" | "trainingId">;

/** The outline is code's; whoever writes the questions names themselves on them. */
const FROM_LESSONS = { model: "code", promptVersion: "course-test", runId: "course-test" };

/** A course's newest test, in the course or waiting outside it for somebody's yes. */
export async function findCourseTest(
  tx: TransactionClient,
  { courseId, organizationId }: OfCourse,
): Promise<{ id: string; isPlaced: boolean; isWritten: boolean; title: string } | null> {
  const test = await tx.lesson.findFirst({
    select: {
      chapters: { select: { chapterId: true }, take: 1 },
      contentStatus: true,
      id: true,
      title: true,
    },
    where: { identityKey: getCourseTestKey({ id: courseId, organizationId }), organizationId },
  });

  return (
    test && {
      id: test.id,
      isPlaced: test.chapters.length > 0,
      isWritten: test.contentStatus === "completed",
      title: test.title,
    }
  );
}

/** Whoever began a course with it finishes it, so an earlier test only gives its name up. */
async function renameTest(tx: TransactionClient, { courseId, organizationId }: OfCourse) {
  const earlier = await findCourseTest(tx, { courseId, organizationId });

  if (earlier) {
    await tx.lesson.update({
      data: { identityKey: getCourseTestKey({ id: earlier.id, organizationId }) },
      where: { id: earlier.id },
    });
  }
}

async function readTested(
  tx: TransactionClient,
  { course, edition }: { course: TeachableCourse; edition: OwnEdition },
) {
  const lessons = course.lessons.filter(({ isTest }) => !isTest);

  const [rows, points] = [
    await tx.lesson.findMany({
      include: { skills: { include: { skill: true }, orderBy: { createdAt: "asc" }, take: 1 } },
      where: { id: { in: lessons.map(({ id }) => id) } },
    }),
    await systemDb(tx, edition.organizationId).teamsPoint.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      where: { state: "taught", trainingId: edition.trainingId },
    }),
  ];

  const byId = new Map(rows.map((row) => [row.id, row]));

  return lessons.flatMap(({ id }) => {
    const row = byId.get(id);
    const skill = row?.skills[0]?.skill;

    return row
      ? [
          {
            row,
            skillId: skill?.id,
            tested: {
              canDo: row.canDo ?? row.description,
              description: row.description,
              rules: points.flatMap(({ lessonId, words }) =>
                lessonId === id && words ? [words] : [],
              ),
              skill: skill?.name ?? row.title,
              title: row.title,
            },
          },
        ]
      : [];
  });
}

/**
 * Makes a course's last questions as a lesson of their own, in no chapter: nobody is asked them before somebody
 * places them. Null for a course with nothing to ask about.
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

  await renameTest(tx, { courseId, organizationId });

  const { about, title } = readTestWords(course.language);

  const spec = planCourseTest({ about, lessons: tested.map((one) => one.tested), title });

  const { id } = await tx.lesson.create({
    data: {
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
    },
  });

  await tx.lessonSkill.createMany({
    data: [...new Set(tested.flatMap(({ skillId }) => skillId ?? []))].map((skillId) => ({
      lessonId: id,
      skillId,
    })),
  });

  return id;
}

/** Takes the test out of a course. What somebody began with it, they finish. */
export async function unplaceCourseTest(
  tx: TransactionClient,
  { courseId, organizationId }: OfCourse,
): Promise<void> {
  const course = await findTeachableCourse(tx, { courseId, organizationId });
  const tests = course?.lessons.filter(({ isTest }) => isTest) ?? [];

  await tx.chapterLesson.deleteMany({
    where: {
      chapter: { courses: { some: { courseId } } },
      lessonId: { in: tests.map(({ id }) => id) },
    },
  });
}

/** Puts a course's newest test at its end, in the place of the one before. */
export async function placeCourseTest(tx: TransactionClient, of: OfCourse): Promise<void> {
  const test = await findCourseTest(tx, of);

  if (!test || test.isPlaced) {
    return;
  }

  await unplaceCourseTest(tx, of);

  const chapter = await tx.courseChapter.findFirstOrThrow({
    include: { chapter: { include: { lessons: { orderBy: { position: "asc" } } } } },
    orderBy: [{ level: "desc" }, { position: "desc" }],
    where: { courseId: of.courseId },
  });

  await placeChapterLessonsInTransaction(tx, {
    chapterId: chapter.chapterId,
    lessonIds: [...chapter.chapter.lessons.map(({ lessonId }) => lessonId), test.id],
  });
}

/** Leaves the name free, so another test can be made later. */
export async function dropCourseTest(tx: TransactionClient, of: OfCourse): Promise<void> {
  await unplaceCourseTest(tx, of);
  await renameTest(tx, of);
}
