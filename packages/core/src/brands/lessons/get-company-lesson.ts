import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { hadAddress } from "./_utils/lesson-addresses";
import { type CompanyCourse, type CourseLesson, type CoverPicture } from "./company-course";
import { type PlacedCourse, findCompanyCourse, listPlacedCourses } from "./company-courses";
import { type CompanyLesson, type NextCompanyLesson } from "./contract";
import { isCourse, listCourseLessons } from "./course-lessons";

type Found = NonNullable<Awaited<ReturnType<typeof findCompanyCourse>>>;
type LessonAddress = Pick<NextCompanyLesson, "courseSlug" | "lessonSlug">;

export type PageLesson = Omit<CompanyLesson, "brand"> & {
  address: LessonAddress;
  /** Its address in each language of the page that has it. */
  addresses: Record<string, LessonAddress>;
  /** False when the address asked for is another language's, which leads to `address`. */
  isHere: boolean;
  /** The first one the next lesson shows, for the device to ask for before it's opened. */
  nextPicture: CoverPicture | null;
};

type Next = { next: NextCompanyLesson | null; nextPicture: CoverPicture | null };

const NOTHING_NEXT: Next = { next: null, nextPicture: null };

function findNext(courses: readonly PlacedCourse[], here: { courseId: string; lessonId: string }) {
  const course = courses.find(({ id }) => id === here.courseId);

  if (!course) {
    return NOTHING_NEXT;
  }

  const open = (from: PlacedCourse, lessonSlug: string | null, lessonId = ""): Next => {
    const lessons = listCourseLessons(from);
    const lesson = lessons.find(({ id }) => id === lessonId) ?? lessons[0];

    return lesson
      ? {
          next: {
            courseSlug: from.slug,
            lessonSlug,
            title: lessonSlug === null ? from.title : lesson.title,
          },
          nextPicture: from.pictures.get(lesson.id) ?? null,
        }
      : NOTHING_NEXT;
  };

  if (isCourse(course)) {
    const lessons = listCourseLessons(course);
    const after = lessons[lessons.findIndex(({ id }) => id === here.lessonId) + 1];
    return after ? open(course, after.slug, after.id) : NOTHING_NEXT;
  }

  const alone = courses.filter((other) => !isCourse(other));
  const after = alone[alone.indexOf(course) + 1];

  // Each product has its own people, so its last lesson leads back to the page.
  return after?.product.id === course.product.id ? open(after, null) : NOTHING_NEXT;
}

/** Which lesson an address names, by its id in the main language, whatever language it's in. */
function findOriginal(
  { originals, versions }: Found,
  { courseSlug, lessonSlug }: LessonAddress,
): string | null {
  const lessons = versions
    .toSorted((one, other) => Number(other.slug === courseSlug) - Number(one.slug === courseSlug))
    .flatMap((course) => listCourseLessons(course));

  const named =
    lessons.find(({ slug }) => lessonSlug === null || slug === lessonSlug) ??
    lessons.find((lesson) => lessonSlug !== null && hadAddress(lesson, lessonSlug));

  return (named && originals.get(named.id)) ?? null;
}

type Said = { address: LessonAddress; course: CompanyCourse; lesson: CourseLesson };

/** The lesson as one language says it. Null where it isn't in that one yet. */
function findIn(
  course: CompanyCourse,
  { originalId, originals }: { originalId: string; originals: Found["originals"] },
): Said | null {
  const lesson = listCourseLessons(course).find(({ id }) => originals.get(id) === originalId);

  return lesson
    ? {
        address: { courseSlug: course.slug, lessonSlug: isCourse(course) ? lesson.slug : null },
        course,
        lesson,
      }
    : null;
}

/**
 * A lesson on a company's page, live or not: whoever calls this checks that the reader may open the
 * page. Playing it takes no account, session or plan. A course's own address opens none of its
 * lessons, so null comes back for it, as for one the page doesn't have now.
 */
export async function getCompanyLesson({
  courseSlug,
  language,
  lessonSlug,
  organizationId,
}: {
  courseSlug: string;
  language: string;
  /** Null for a lesson by itself. */
  lessonSlug: string | null;
  organizationId: string;
}): Promise<PageLesson | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const [found, { listed: courses }] = await Promise.all([
    findCompanyCourse({ language, organizationId, slug: courseSlug }),
    listPlacedCourses({ language, organizationId }),
  ]);

  if (!found || isCourse(found.course) !== (lessonSlug !== null)) {
    return null;
  }

  const { course: asked, originals, versions } = found;
  const originalId = findOriginal(found, { courseSlug, lessonSlug });

  if (!originalId) {
    return null;
  }

  const all = versions.flatMap((version) => findIn(version, { originalId, originals }) ?? []);

  // A lesson added since isn't in every language yet, and its address still opens it.
  const said =
    all.find(({ course }) => course.id === asked.id) ??
    all.find(({ course }) => course.slug === courseSlug) ??
    all[0];

  const loaded = said && (await getLoadedPlayableLesson(said.lesson.id));

  if (!said || loaded?.result.status !== "ready") {
    return null;
  }

  const { address, course, lesson } = said;

  return {
    ...findNext(courses, { courseId: course.id, lessonId: lesson.id }),
    address,
    addresses: Object.fromEntries(all.map((each) => [each.course.language, each.address])),
    course,
    isHere: address.courseSlug === courseSlug && address.lessonSlug === lessonSlug,
    lesson: loaded.result.lesson,
  };
}
