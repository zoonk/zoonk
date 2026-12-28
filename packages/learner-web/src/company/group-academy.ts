import { OWN_LIST_COURSES } from "@zoonk/core/brands/academy/own-list";
import { type BrandCourse, type BrandProfile } from "@zoonk/core/brands/directory/contract";

export type Guide = { courses: BrandCourse[]; product: BrandCourse["product"] };

export type Shelf = { courses: BrandCourse[]; guides: Guide[]; id: string; title: string | null };

/** What a company teaches, as its own page and its page on zoonk.com both read it. */
export type Academy = { firstCourses: readonly BrandCourse[]; shelves: readonly Shelf[] };

/**
 * A page's courses as a list for each topic, then the products with enough to learn for a list of
 * their own, and the rest of the first courses together.
 */
export function groupAcademy({
  allCourses,
  topics,
}: Pick<BrandProfile, "allCourses" | "topics">): Academy {
  const own = allCourses.filter(({ byZoonk }) => !byZoonk);
  const ideas = own.filter(({ isHowTo }) => !isHowTo);
  const howTo = own.filter(({ isHowTo }) => isHowTo);

  const guides = [...Map.groupBy(howTo, ({ product }) => product.id).values()].flatMap((group) =>
    group[0] ? [{ courses: group, product: group[0].product }] : [],
  );

  const shelves = [
    ...topics.map(({ id, name }) => ({
      courses: ideas.filter(({ topicId }) => topicId === id),
      guides: [],
      id,
      title: name,
    })),
    {
      courses: ideas.filter(({ topicId }) => topicId === null),
      guides: guides.filter((guide) => guide.courses.length >= OWN_LIST_COURSES),
      id: "others",
      title: null,
    },
  ];

  return {
    firstCourses: guides
      .filter((guide) => guide.courses.length < OWN_LIST_COURSES)
      .flatMap((guide) => guide.courses),
    shelves: shelves.filter((shelf) => shelf.courses.length > 0 || shelf.guides.length > 0),
  };
}
