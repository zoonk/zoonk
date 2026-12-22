import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { getContentLocale } from "@zoonk/utils/locale";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import {
  COURSE_LIST_CACHE_TAG,
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getCourseRouteCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";
import { instrumentIdentityKey } from "./contract";
import { type InstrumentCourseContent, buildInstrumentCourse } from "./instrument-course-content";
import { type InstrumentId, instrumentIdSchema } from "./play-contract";
import { type InstrumentCourseKey, saveInstrumentCourse } from "./save-instrument-course";

type CourseTarget = InstrumentCourseKey & { content: InstrumentCourseContent };

async function findCurrentCourse(
  { content, instrument, language }: CourseTarget,
  db: TransactionClient = prisma,
): Promise<{ id: string } | null> {
  return db.course.findUnique({
    select: { id: true },
    where: { instrumentLanguage: { instrument, language }, promptVersion: content.version },
  });
}

/** Plans that already teach these rows change with them; a first publish has none. */
async function lockReadingPlans(tx: TransactionClient, target: CourseTarget): Promise<void> {
  const { content, instrument, language } = target;

  const course = await tx.course.findUnique({
    select: { id: true },
    where: { instrumentLanguage: { instrument, language } },
  });

  if (!course) {
    return;
  }

  const keysOf = (items: readonly { key: string }[]) => ({
    identityKey: { in: items.map(({ key }) => instrumentIdentityKey({ instrument, key })) },
    language,
  });

  const lessonKeys = keysOf(content.chapters.flatMap((chapter) => chapter.lessons));
  const select = { id: true };
  const chapters = await tx.chapter.findMany({ select, where: keysOf(content.chapters) });
  const lessons = await tx.lesson.findMany({ select, where: lessonKeys });
  const skills = await tx.skill.findMany({ select, where: lessonKeys });

  await lockPlanSourceWrite(tx, {
    chapterIds: chapters.map(({ id }) => id),
    courseIds: [course.id],
    lessonIds: lessons.map(({ id }) => id),
    skillIds: skills.map(({ id }) => id),
  });
}

async function writeCourse(target: CourseTarget): Promise<string> {
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { slug: AI_ORG_SLUG },
  });

  const saved = await writePlanInputs(async (tx) => {
    await lockReadingPlans(tx, target);
    await lockCourseHome({ homeId: organization.id, transaction: tx });
    const current = await findCurrentCourse(target, tx);

    return current ?? saveInstrumentCourse(tx, { ...target, organizationId: organization.id });
  });

  if (!("course" in saved)) {
    return saved.id;
  }

  const { chapters, course, lessons } = saved;

  revalidateCourseContent([
    COURSE_LIST_CACHE_TAG,
    getCourseCacheTag(course.id),
    getCourseCurriculumCacheTag(course.id),
    getCourseRouteCacheTag({ brandSlug: organization.slug, courseSlug: course.slug }),
    ...chapters.map((chapter) => getLibraryChapterCacheTag(chapter.id)),
    ...lessons.map((lesson) => getLibraryLessonCacheTag(lesson.id)),
  ]);

  return course.id;
}

/**
 * Finds the instrument's course in the learner's language, or writes it from code, with no model
 * call; every lesson is ready to play at once. A changed method rewrites only what it changed.
 * Null for an instrument or a language Zoonk doesn't teach.
 */
export async function publishInstrumentCourse({
  instrument,
  language: tag,
}: {
  instrument: InstrumentId;
  language: string;
}): Promise<{ courseId: string; title: string } | null> {
  const language = getContentLocale(tag);
  const content = language && buildInstrumentCourse({ instrument, language });

  if (!language || !content) {
    return null;
  }

  const target = { content, instrument, language };
  const current = await findCurrentCourse(target);
  return { courseId: current?.id ?? (await writeCourse(target)), title: content.title };
}

/** Internal, for the daily sweep: a corrected method reaches the learners already on a course. */
export async function updateInstrumentCourses(): Promise<number> {
  const courses = await prisma.course.findMany({
    select: { instrument: true, language: true, promptVersion: true },
    where: { instrument: { not: null } },
  });

  const outcomes = [];

  for (const { instrument: id, language: tag, promptVersion } of courses) {
    const instrument = instrumentIdSchema.safeParse(id).data;
    const language = getContentLocale(tag);
    const content = instrument && language && buildInstrumentCourse({ instrument, language });

    if (instrument && language && content && content.version !== promptVersion) {
      // oxlint-disable-next-line no-await-in-loop -- Each course is one write under the same lock.
      outcomes.push(await writeCourse({ content, instrument, language }));
    }
  }

  return outcomes.length;
}
