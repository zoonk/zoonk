import "server-only";
import { db, foundRow } from "@zoonk/db";
import { readDocumentPage } from "../documents/_utils/document-page";
import { loadDocumentPages } from "../documents/load-document-pages";
import { findEarlierFiles } from "../material/find-earlier-files";
import { type MaterialBlock } from "../material/material-contract";
import { takeParts } from "../material/page-parts";
import { withoutPictures } from "../material/page-pictures";
import { takeVideo, writeVideo } from "../material/page-video";
import { readMaterial } from "../material/read-material";
import { type LessonPlace } from "../material/to-written-draft";
import { type Failure, fail, getAsk } from "./_utils/ask-place";
import { pickCoursePages } from "./_utils/course-pages";
import { type AskRow, findAsk } from "./_utils/draft-ask-row";
import { type LessonPage, type OpenedPages, openLessonPages } from "./_utils/open-lesson-pages";

/** Twice the longest page of a course we measured, and what a lesson's price covers. */
const MOST_CHARACTERS = 80_000;
/** Beside a course's own pages. */
const MOST_COURSE_PICTURES = 12;
const MOST_BEFORE = 12;
const MOST_ABOUT = 6000;

export type AskedMaterial = OpenedPages & {
  /** Files as the lessons before leave them. */
  earlier: MaterialBlock[];
  /** Its name in a course, the names of those before it, and what the course needs. */
  lesson: { before: string[]; needs: string; title: string } | null;
  place: LessonPlace;
  status: "read";
};

async function readLinks(links: readonly string[]): Promise<Failure | { pages: LessonPage[] }> {
  const reads = await Promise.all(
    links.map(async (url) => ({
      read: await readDocumentPage({ base: null, isMarkdownSite: true, url }),
      url,
    })),
  );

  const failed = reads.find(({ read }) => read.status !== "read");

  if (failed?.read.status === "unavailable") {
    throw new Error("A company's page didn't answer");
  }

  return failed
    ? fail("unreadable", failed.url)
    : { pages: reads.flatMap(({ read }) => (read.status === "read" ? read.page : [])) };
}

const isTooLong = (pages: readonly LessonPage[]) =>
  pages.reduce((sum, { text }) => sum + text.length, 0) > MOST_CHARACTERS;

/** What one lesson is written from: the links, files and pictures someone put in the box. */
export async function readAskedMaterial(askId: string): Promise<AskedMaterial | Failure> {
  const { ask, input } = await getAsk(askId, "material");
  const { askedById: userId, organizationId } = ask;

  // Whoever pressed deleted their account, so nobody waits for it and the pictures would be nobody's.
  if (!userId) {
    return fail("broke");
  }

  const [linked, documents] = await Promise.all([
    readLinks(input.links),
    loadDocumentPages({ documentIds: input.documentIds, organizationId }),
  ]);

  if ("status" in linked) {
    return linked;
  }

  const pages = [
    ...linked.pages.map(({ text, title, url }) => ({ text, title, url })),
    ...documents.flatMap((document) =>
      document.pages.map(({ text, title, url }) => ({ text, title, url })),
    ),
  ];

  if (isTooLong(pages)) {
    return fail("tooMuch");
  }

  return {
    earlier: [],
    lesson: null,
    ...(await openLessonPages({
      actor: { organizationId, userId },
      language: input.language,
      own: input.pictureIds,
      pages,
    })),
    place: input,
    status: "read",
  };
}

const LESSON_PAGES = {
  columns: { id: true, title: true },
  with: {
    sources: {
      columns: { articles: true },
      // A lesson is one page, or a part of one.
      orderBy: { createdAt: "asc" },
      with: { source: { columns: { extractedText: true, id: true, title: true, url: true } } },
    },
  },
} as const;

async function findCourseLessons(courseId: string) {
  const course = foundRow(
    await db.query.courses.findFirst({
      columns: { language: true },
      where: { id: courseId },
      with: {
        academyCourse: { columns: { needs: true, productId: true } },
        courseChapters: {
          columns: {},
          orderBy: { position: "asc" },
          with: {
            chapter: {
              columns: {},
              with: {
                lessons: {
                  columns: {},
                  orderBy: { position: "asc" },
                  with: { lesson: LESSON_PAGES },
                },
              },
            },
          },
        },
      },
    }),
  );

  return {
    language: course.language,
    lessons: course.courseChapters.flatMap(({ chapter }) =>
      chapter.lessons.map(({ lesson }) => ({
        id: lesson.id,
        pageIds: lesson.sources.map(({ source }) => source.id),
        pages: lesson.sources.map(({ articles, source }) => {
          const { address, text } = takeVideo(source.extractedText ?? "");

          return {
            // A page that became two lessons has one video for both.
            text: writeVideo(takeParts(text, articles), address),
            title: source.title,
            url: source.url,
          };
        }),
        title: lesson.title,
      })),
    ),
    needs: course.academyCourse?.needs ?? "",
    productId: course.academyCourse?.productId ?? null,
  };
}

/** The company's course on its page that a lesson is in, live or not. */
async function findCourseOf({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}): Promise<string | null> {
  const course = await db.query.courses.findFirst({
    columns: { id: true },
    where: {
      academyCourse: true,
      archivedAt: { isNull: true },
      courseChapters: { chapter: { lessons: { lessonId } } },
      organizationId,
    },
  });

  return course?.id ?? null;
}

/**
 * Where a site introduces the course, for its first lesson: what people need before they start, such
 * as an account, is often said only there. The pictures and the video there are of no step. None when that page is
 * a lesson itself.
 */
async function readAbout({
  organizationId,
  suggested,
  taughtIds,
}: {
  organizationId: string;
  suggested: AskRow | null;
  /** The pages the course's lessons are from. */
  taughtIds: readonly string[];
}): Promise<LessonPage[]> {
  if (suggested?.input.kind !== "course") {
    return [];
  }

  const { documentIds, section } = suggested.input;
  const documents = await loadDocumentPages({ documentIds, organizationId });
  const { index } = pickCoursePages(documents, section);

  return index && !taughtIds.includes(index.id)
    ? [
        {
          text: withoutPictures(takeVideo(index.text).text).slice(0, MOST_ABOUT),
          title: index.title,
          url: index.url,
        },
      ]
    : [];
}

/** What a course's lesson is written from: its own pages, and the files the lessons before left. */
export async function readLessonMaterial(askId: string): Promise<AskedMaterial | Failure> {
  const { ask, input } = await getAsk(askId, "lesson");
  const { askedById: userId, organizationId } = ask;
  const { lessonId } = input;
  const courseId = await findCourseOf({ lessonId, organizationId });

  if (!userId || !courseId) {
    return fail("broke");
  }

  const [{ language, lessons, needs, productId }, suggested] = await Promise.all([
    findCourseLessons(courseId),
    // The course goes by the id of the ask that suggested it.
    findAsk({ id: courseId, organizationId }),
  ]);

  const index = lessons.findIndex(({ id }) => id === lessonId);
  const lesson = foundRow(lessons[index]);

  if (isTooLong(lesson.pages)) {
    return fail("tooMuch");
  }

  const material = readMaterial(lesson.pages);

  const fitting = (suggested?.report?.pictures ?? []).filter(({ pageId }) =>
    lesson.pageIds.includes(pageId),
  );

  // A picture nobody used goes after a month.
  const own = await db.query.brandAttachments.findMany({
    columns: { id: true },
    limit: MOST_COURSE_PICTURES,
    where: { id: { in: fitting.map(({ id }) => id) }, organizationId },
  });

  const about =
    index === 0
      ? await readAbout({
          organizationId,
          suggested,
          taughtIds: lessons.flatMap(({ pageIds }) => pageIds),
        })
      : [];

  const opened = await openLessonPages({
    actor: { organizationId, userId },
    language,
    own: own.map(({ id }) => id),
    pages: [...lesson.pages, ...about],
  });

  const before = lessons.slice(0, index);

  return {
    earlier: findEarlierFiles({ before: before.map(({ pages }) => readMaterial(pages)), material }),
    lesson: {
      before: before.slice(-MOST_BEFORE).map(({ title }) => title),
      needs,
      title: lesson.title,
    },
    ...opened,
    place: { language, problemId: null, productId, title: lesson.title },
    status: "read",
  };
}
