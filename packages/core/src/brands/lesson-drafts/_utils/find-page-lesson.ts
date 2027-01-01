import "server-only";
import { type GenerationStatus, type TransactionClient, db } from "@zoonk/db";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { toLessonAddresses } from "../../lessons/_utils/lesson-addresses";
import { OWN_PICTURE, coverChoiceSchema } from "../../lessons/cover-icons";
import { toDraft } from "../from-steps";

type TaughtCourse = {
  academyCourse: { position: number | null } | null;
  courseChapters: readonly {
    chapter: {
      lessons: readonly { lesson: { contentStatus: GenerationStatus; id: string; slug: string } }[];
    };
  }[];
};

const listLessons = ({ courseChapters }: TaughtCourse) =>
  courseChapters.flatMap(({ chapter }) => chapter.lessons.map(({ lesson }) => lesson));

/** One being made is a course from its first lesson, though a page calls it that from its second. */
const isSeries = (course: TaughtCourse) =>
  listLessons(course).length > 1 || course.academyCourse?.position === null;

function findSlug(course: TaughtCourse, lessonId: string): string | null {
  const open = listLessons(course).filter((lesson) => lesson.contentStatus === "completed");
  return toLessonAddresses(open).get(lessonId) ?? null;
}

/**
 * A lesson of one of the company's page courses, whatever language, hidden, live or neither. One that
 * several courses have is read in the one it was made in.
 */
export async function findPageLesson(
  { lessonId, organizationId }: { lessonId: string; organizationId: string },
  client: TransactionClient = db,
) {
  const courses = await client.query.courses.findMany({
    columns: { id: true, slug: true, title: true },
    orderBy: { id: "asc" },
    where: {
      academyCourse: true,
      archivedAt: { isNull: true },
      courseChapters: { chapter: { lessons: { lessonId } } },
      organizationId,
    },
    with: {
      academyCourse: { with: { original: true } },
      courseChapters: {
        columns: {},
        orderBy: { position: "asc" },
        with: {
          chapter: {
            columns: { id: true },
            with: {
              lessons: {
                columns: { lessonId: true },
                orderBy: { position: "asc" },
                with: { lesson: { columns: { contentStatus: true, id: true, slug: true } } },
              },
            },
          },
        },
      },
    },
  });

  const lesson =
    courses.length > 0 &&
    (await client.query.lessons.findFirst({
      columns: { homeChapterId: true, id: true, language: true, title: true },
      where: { id: lessonId },
      with: {
        skills: { columns: { skillId: true } },
        steps: {
          orderBy: { position: "asc" },
          where: CURRENT_STEPS,
          with: { optionPictures: { columns: { mediaAssetId: true, optionId: true } } },
        },
      },
    }));

  const homeId = lesson ? lesson.homeChapterId : null;

  const course =
    courses.find(({ courseChapters }) =>
      courseChapters.some(({ chapter }) => chapter.id === homeId),
    ) ?? courses[0];

  const place = course?.academyCourse?.original ?? course?.academyCourse;

  if (!lesson || !course || !place?.kind) {
    return null;
  }

  return {
    course: {
      id: course.id,
      isHidden: place.hiddenAt !== null,
      isLive: course.academyCourse?.position !== null && place.position !== null,
      isSeries: isSeries(course),
      placeId: place.courseId,
      slug: course.slug,
      title: course.title,
    },
    /** The courses that show it, which a change here reaches too. */
    courses: courses.filter((row) => isSeries(row)).map(({ id, title }) => ({ id, title })),
    draft: toDraft({
      cover: coverChoiceSchema.safeParse(place.icon ?? OWN_PICTURE).data ?? null,
      kind: place.kind,
      language: lesson.language,
      productId: place.productId,
      steps: lesson.steps,
      title: lesson.title,
    }),
    id: lesson.id,
    skillIds: lesson.skills.map(({ skillId }) => skillId),
    /** Its address within its course. Null for a lesson by itself, or one nobody wrote. */
    slug: isSeries(course) ? findSlug(course, lessonId) : null,
    steps: lesson.steps,
    version: lesson.steps[0]?.version ?? 0,
  };
}

export type PageLesson = NonNullable<Awaited<ReturnType<typeof findPageLesson>>>;
