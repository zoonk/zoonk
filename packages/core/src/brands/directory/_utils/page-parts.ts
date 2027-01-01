import { db, foundRow } from "@zoonk/db";
import { groupByTopic, topicsIn } from "../../academy/page-topics";
import { listCompanyCourses } from "../../lessons/company-courses";
import { type BrandProfile } from "../contract";
import { productsIn, toListedProduct } from "./listed-products";
import { toZoonkCourse, zoonkCoursesIn } from "./zoonk-courses";

export type PageParts = Pick<
  BrandProfile,
  "allCourses" | "companyCourses" | "links" | "products" | "topics"
>;

/**
 * What a brand's page is made of in one language, whoever may open it: callers check that. `from`
 * says whose courses it lists.
 */
export async function readPageParts({
  from: { company, zoonk },
  language,
  organizationId,
}: {
  from: { company: boolean; zoonk: boolean };
  language: string;
  organizationId: string;
}): Promise<PageParts> {
  const place = { language, organizationId };

  const [{ brandTopics, links, products }, companyCourses, courses] = await Promise.all([
    db.query.organizations
      .findFirst({
        columns: { links: true },
        where: { id: organizationId },
        with: { brandTopics: topicsIn(language), products: productsIn(language) },
      })
      .then(foundRow),
    company ? listCompanyCourses(place) : [],
    zoonk ? db.query.courses.findMany(zoonkCoursesIn({ language, organizationId })) : [],
  ]);

  const own = groupByTopic({ courses: companyCourses, topics: brandTopics });

  const ours = groupByTopic({
    courses: courses.flatMap((course) => toZoonkCourse(course)),
    topics: brandTopics,
  });

  const topics = [...own.topics, ...ours.topics];

  return {
    allCourses: ours.courses,
    companyCourses: own.courses,
    links: links ?? [],
    products: products.map((product) => toListedProduct(product)),
    topics: brandTopics.flatMap(({ id }) => topics.find((topic) => topic.id === id) ?? []),
  };
}
