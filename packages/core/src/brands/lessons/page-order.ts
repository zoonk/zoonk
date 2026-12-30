import "server-only";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type TeamPage, openTeamPage } from "../_utils/team-page";
import { type TeamTopic, listTeamTopics } from "../academy/team-topics";
import { type PlacedCourse, listPlacedCourses } from "./company-courses";

export type { PlacedCourse } from "./company-courses";

/** One product's lessons. The ones of one kind trade places among themselves. */
export type ProductLessons = {
  howTo: PlacedCourse[];
  product: PlacedCourse["product"];
  why: PlacedCourse[];
};

export type PageOrder = {
  hidden: PlacedCourse[];
  products: ProductLessons[];
  /** Every topic, one nobody sees yet included. */
  topics: TeamTopic[];
};

/** A company's page as it's put together: each product's lessons in their order, and its topics. */
export async function readPageOrder(page: {
  language: string;
  organizationId: string;
}): Promise<PageOrder> {
  const [{ hidden, listed }, topics] = await Promise.all([
    listPlacedCourses(page),
    listTeamTopics(page),
  ]);

  const products = [...Map.groupBy(listed, ({ product }) => product.id).values()].flatMap(
    (courses) =>
      courses[0]
        ? [
            {
              howTo: courses.filter(({ kind }) => kind === "howTo"),
              product: courses[0].product,
              why: courses.filter(({ kind }) => kind === "why"),
            },
          ]
        : [],
  );

  return { hidden, products, topics };
}

/** The same for the person putting it in order. */
export async function getPageOrder({
  language: asked,
  organizationId: company,
}: { language?: string; organizationId?: string } = {}): Promise<
  BrandRefusal | { order: PageOrder; page: TeamPage; status: "ready" }
> {
  "use cache: private";

  const opened = await openTeamPage({ asked, company });

  if (opened.status !== "ready") {
    return opened;
  }

  const { organizationId, page } = opened;
  const order = await readPageOrder({ language: page.language, organizationId });
  return { order, page, status: "ready" };
}
