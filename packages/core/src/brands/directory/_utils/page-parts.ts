import { db, foundRow } from "@zoonk/db";
import { getAcademy } from "../../academy/get-academy";
import { groupByTopic, topicsIn } from "../../academy/page-topics";
import { PRODUCT_ORDER } from "../../products/product-order";
import { type BrandProfile } from "../contract";
import { toBrandCourse } from "./brand-course";
import { toZoonkCourse, zoonkCoursesIn } from "./zoonk-courses";

export type PageParts = Pick<BrandProfile, "courses" | "links" | "products" | "topics">;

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

  const [{ brandSite, brandTopics, links, products }, academy, courses] = await Promise.all([
    db.query.organizations
      .findFirst({
        columns: { links: true },
        where: { id: organizationId },
        with: {
          brandSite: { columns: { languages: true } },
          brandTopics: topicsIn(language),
          products: {
            columns: { id: true, imageUrl: true, name: true, slug: true },
            orderBy: PRODUCT_ORDER,
            where: { archivedAt: { isNull: true } },
            with: { words: { columns: { line: true }, where: { language } } },
          },
        },
      })
      .then(foundRow),
    company ? getAcademy(place) : null,
    zoonk ? db.query.courses.findMany(zoonkCoursesIn({ language, organizationId })) : [],
  ]);

  // A language the company turned off keeps its words, for when it's back.
  const isOffered = !company || brandSite?.languages.includes(language);

  return {
    ...groupByTopic({
      courses: [
        ...(academy?.courses.map((course) => toBrandCourse(course)) ?? []),
        ...courses.flatMap((course) => toZoonkCourse(course)),
      ],
      topics: brandTopics,
    }),
    links: links ?? [],
    products: products.map(({ words: [words], ...product }) => ({
      ...product,
      line: (isOffered && words?.line) || null,
    })),
  };
}
