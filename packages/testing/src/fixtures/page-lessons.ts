import { randomUUID } from "node:crypto";
import { type AcademyCourseKind, db, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { courseFixture } from "./courses";
import { courseChapterFixture, libraryChapterFixture } from "./library-chapters";
import { chapterLessonFixture, libraryLessonFixture } from "./library-lessons";
import { libraryStepFixture, mediaAssetFixture } from "./library-steps";

const PICTURE = {
  height: 720,
  url: `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="390" height="720"><rect width="390" height="720" fill="#dde7e3"/></svg>')}`,
  width: 390,
};

export const PRODUCT_ACTION = { label: "Try the switch", url: "https://lamps.example/switch" };

export const RINGED = "Wall switch";

async function writtenLesson({
  action,
  chapterId,
  language,
  organizationId,
  originalId,
  title,
}: {
  action: typeof PRODUCT_ACTION | null;
  chapterId: string;
  language: string;
  organizationId: string;
  originalId: string | null;
  title: string;
}) {
  const [lesson, picture] = await Promise.all([
    libraryLessonFixture({
      contentStatus: "completed",
      description: "",
      homeChapterId: chapterId,
      language,
      normalizedTitle: `${normalizeString(title)} ${randomUUID()}`,
      organizationId,
      originalId,
      title,
    }),
    mediaAssetFixture(PICTURE),
  ]);

  await Promise.all([
    libraryStepFixture({
      content: {
        frame: { height: 0.5, width: 1, x: 0, y: 0 },
        image: { alt: "A lamp beside its switch", prompt: "A lamp beside its switch" },
        ring: { height: 0.1, width: 0.4, x: 0.3, y: 0.2 },
        text: `Press the **${RINGED}**.`,
      },
      lessonId: lesson.id,
      mediaAssetId: picture.id,
      position: 0,
    }),
    libraryStepFixture({
      content: { ...(action && { action }), text: "The lamp is on." },
      lessonId: lesson.id,
      position: 1,
    }),
  ]);

  return lesson;
}

/** The chapters and lessons a translation says again, in their order. */
async function readOriginal(courseId: string) {
  const places = await db.query.courseChapters.findMany({
    orderBy: { position: "asc" },
    where: { courseId },
    with: {
      chapter: { with: { lessons: { columns: { lessonId: true }, orderBy: { position: "asc" } } } },
    },
  });

  return places.map(({ chapter }) => ({
    id: chapter.id,
    lessonIds: chapter.lessons.map(({ lessonId }) => lessonId),
  }));
}

export async function pageCourseFixture({
  action = PRODUCT_ACTION,
  chapters = 1,
  hiddenAt = null,
  kind = "howTo",
  language = "en",
  lessons = 1,
  organizationId,
  originalId,
  position = 0,
  productId,
  title = "Turn on a lamp",
  topicId = null,
}: {
  /** What each lesson's last screen opens. */
  action?: typeof PRODUCT_ACTION | null;
  /** Each with as many `lessons`. */
  chapters?: number;
  hiddenAt?: Date | null;
  kind?: AcademyCourseKind;
  language?: string;
  lessons?: number;
  organizationId: string;
  originalId?: string;
  /** Null for a course its team still makes. */
  position?: number | null;
  productId: string;
  title?: string;
  topicId?: string | null;
}) {
  const place = originalId ? { originalId, position } : { hiddenAt, kind, position, productId };
  const original = originalId ? await readOriginal(originalId) : [];

  const course = await courseFixture({
    brandTopicId: topicId,
    description: `${title}, start to end`,
    isPublished: false,
    language,
    normalizedTitle: normalizeString(title),
    organizationId,
    outlineStatus: "completed",
    slug: `lesson-${randomUUID()}`,
    title,
    visibility: "public",
  });

  const written = await Promise.all(
    Array.from({ length: chapters }, async (_chapter, at) => {
      const chapter = await libraryChapterFixture({
        homeCourseId: course.id,
        language,
        organizationId,
        originalId: original[at]?.id ?? null,
        outlineStatus: "completed",
        title: chapters > 1 ? `${title}, chapter ${String(at + 1)}` : title,
      });

      await courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: at });

      return Promise.all(
        Array.from({ length: lessons }, async (_lesson, index) => {
          const lesson = await writtenLesson({
            action,
            chapterId: chapter.id,
            language,
            organizationId,
            originalId: original[at]?.lessonIds[index] ?? null,
            title:
              chapters * lessons > 1 ? `${title}, part ${String(at * lessons + index + 1)}` : title,
          });

          await chapterLessonFixture({
            chapterId: chapter.id,
            lessonId: lesson.id,
            position: index,
          });

          return lesson;
        }),
      );
    }),
  );

  await db.insert(tables.academyCourses).values({ ...place, courseId: course.id, language });

  return { course, lessons: written.flat() };
}
