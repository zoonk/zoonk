import "server-only";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type TeamPage, openTeamPage } from "../_utils/team-page";
import { type TeamTopic, listTeamTopics } from "../academy/team-topics";
import { type PlacedCourse, listPlacedCourses } from "./company-courses";

export type { PlacedCourse } from "./company-courses";

export type ProductLessons = { lessons: PlacedCourse[]; product: PlacedCourse["product"] };

export type PageOrder = { hidden: PlacedCourse[]; products: ProductLessons[]; topics: TeamTopic[] };

export async function readPageOrder(page: {
  language: string;
  organizationId: string;
}): Promise<PageOrder> {
  const [{ hidden, listed }, topics] = await Promise.all([
    listPlacedCourses(page),
    listTeamTopics(page),
  ]);

  const products = [...Map.groupBy(listed, ({ product }) => product.id).values()].flatMap(
    (lessons) => (lessons[0] ? [{ lessons, product: lessons[0].product }] : []),
  );

  return { hidden, products, topics };
}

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
