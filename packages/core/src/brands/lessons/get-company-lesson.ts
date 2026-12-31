import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import {
  type CompanyCourse,
  type CoverPicture,
  isCourse,
  listCourseLessons,
} from "./company-course";
import { type PlacedCourse, findCompanyCourse, listPlacedCourses } from "./company-courses";
import { type CompanyLesson, type NextCompanyLesson } from "./contract";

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

/** A translation has its original's lessons in their order, so one stands in the same place in each. */
function toAddress(course: CompanyCourse, place: number): LessonAddress {
  return {
    courseSlug: course.slug,
    lessonSlug: isCourse(course) ? (listCourseLessons(course)[place]?.slug ?? null) : null,
  };
}

/** Where a lesson stands in its course, by its address in any language. */
function findPlace(
  versions: readonly CompanyCourse[],
  { courseSlug, lessonSlug }: LessonAddress,
): number {
  if (lessonSlug === null) {
    return 0;
  }

  const places = versions
    .toSorted((one, other) => Number(other.slug === courseSlug) - Number(one.slug === courseSlug))
    .map((course) => listCourseLessons(course).findIndex(({ slug }) => slug === lessonSlug));

  return places.find((place) => place !== -1) ?? -1;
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

  const { course, versions } = found;
  const place = findPlace(versions, { courseSlug, lessonSlug });
  const listed = listCourseLessons(course)[place];
  const loaded = listed ? await getLoadedPlayableLesson(listed.id) : null;

  const address = toAddress(course, place);

  return listed && loaded?.result.status === "ready"
    ? {
        ...findNext(courses, { courseId: course.id, lessonId: listed.id }),
        address,
        addresses: Object.fromEntries(
          versions.map((version) => [version.language, toAddress(version, place)]),
        ),
        course,
        isHere: address.courseSlug === courseSlug && address.lessonSlug === lessonSlug,
        lesson: loaded.result.lesson,
      }
    : null;
}
