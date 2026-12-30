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

/** The button into the company's product every lesson here ends on. */
export const PRODUCT_ACTION = { label: "Try the switch", url: "https://lamps.example/switch" };

/** What the first screen's ring is on, by the name its line gives it. */
export const RINGED = "Wall switch";

async function writtenLesson({
  chapterId,
  language,
  organizationId,
  title,
}: {
  chapterId: string;
  language: string;
  organizationId: string;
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
      content: { action: PRODUCT_ACTION, text: "The lamp is on." },
      lessonId: lesson.id,
      position: 1,
    }),
  ]);

  return lesson;
}

/** A course on a company's page, written: one lesson, or a few that go in order. */
export async function pageCourseFixture({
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
  hiddenAt?: Date | null;
  kind?: AcademyCourseKind;
  language?: string;
  lessons?: number;
  organizationId: string;
  /** The course it translates, which holds its place. */
  originalId?: string;
  position?: number;
  productId: string;
  title?: string;
  topicId?: string | null;
}) {
  const place = originalId ? { originalId } : { hiddenAt, kind, position, productId };

  const [course, chapter] = await Promise.all([
    courseFixture({
      brandTopicId: topicId,
      isPublished: false,
      language,
      normalizedTitle: normalizeString(title),
      organizationId,
      outlineStatus: "completed",
      slug: `lesson-${randomUUID()}`,
      title,
      visibility: "public",
    }),
    libraryChapterFixture({ language, organizationId, outlineStatus: "completed", title }),
  ]);

  await courseChapterFixture({ chapterId: chapter.id, courseId: course.id });

  const written = await Promise.all(
    Array.from({ length: lessons }, async (_, index) => {
      const lesson = await writtenLesson({
        chapterId: chapter.id,
        language,
        organizationId,
        title: lessons > 1 ? `${title}, part ${String(index + 1)}` : title,
      });

      await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: index });
      return lesson;
    }),
  );

  await db
    .insert(tables.academyCourses)
    .values({ ...place, courseId: course.id, language, line: title, plan: [] });

  return { course, lessons: written };
}
