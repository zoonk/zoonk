import "server-only";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { PRODUCT_ORDER } from "../products/product-order";
import { type TeamAcademy, readTeamAcademy } from "./read-team-academy";

export type { TeamCourse } from "./read-team-academy";

export type BrandAcademy = TeamAcademy & {
  color: string | null;
  language: string;
  /** The languages the page is written in, the main one first. */
  languages: string[];
  /** The page in this language, which an order of its courses, topics or products names. */
  pageId: string | null;
  /** What the company offers, for a page with no course yet. */
  products: { id: string; name: string }[];
  /** The courses with a change someone proposed, to them or to anything in them. */
  waiting: string[];
};

async function findWaiting(organizationId: string): Promise<string[]> {
  const proposed = await db
    .selectDistinct({ unitId: tables.contentFixes.unitId })
    .from(tables.contentFixes)
    .where(matching.contentFixes({ organizationId, status: "proposed" }));

  const unitIds = { in: proposed.map(({ unitId }) => unitId) };

  const courses =
    proposed.length > 0
      ? await db.query.courses.findMany({
          columns: { id: true },
          where: {
            OR: [
              { id: unitIds },
              { courseChapters: { chapterId: unitIds } },
              { courseChapters: { chapter: { lessons: { lessonId: unitIds } } } },
            ],
            academyCourse: true,
            organizationId,
          },
        })
      : [];

  return courses.map(({ id }) => id);
}

/** The courses on a company's page as customers see them, for its team to put in order. */
export async function getBrandAcademy({
  language: asked,
  organizationId: company,
}: { language?: string; organizationId?: string } = {}): Promise<
  BrandRefusal | (BrandAcademy & { status: "ready" })
> {
  "use cache: private";

  const reader = await getBrandReader(company);

  if (reader.status !== "ready") {
    return reader;
  }

  const { organizationId } = reader;
  cacheTag(siteTag(organizationId));

  const { brandPages, brandSite, products } = foundRow(
    await db.query.organizations.findFirst({
      columns: {},
      where: { id: organizationId },
      with: {
        brandPages: { columns: { id: true, language: true } },
        brandSite: { columns: { color: true, languages: true } },
        products: {
          columns: { id: true, name: true },
          orderBy: PRODUCT_ORDER,
          where: { archivedAt: { isNull: true } },
        },
      },
    }),
  );

  const offered = brandSite?.languages ?? [];
  const languages = offered.filter((code) => brandPages.some((page) => page.language === code));
  const language = languages.find((code) => code === asked) ?? languages[0] ?? "en";

  const [academy, waiting] = await Promise.all([
    readTeamAcademy({ language, organizationId }),
    findWaiting(organizationId),
  ]);

  return {
    ...academy,
    color: brandSite?.color ?? null,
    language,
    languages,
    pageId: brandPages.find((page) => page.language === language)?.id ?? null,
    products,
    status: "ready",
    waiting,
  };
}
