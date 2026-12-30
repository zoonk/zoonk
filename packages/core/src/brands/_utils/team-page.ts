import "server-only";
import { db, foundRow } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { PRODUCT_ORDER } from "../products/product-order";
import { type BrandRefusal } from "./brand-actor";
import { getBrandReader } from "./brand-reader";

async function readPage({ asked, organizationId }: { asked?: string; organizationId: string }) {
  const { brandPages, brandSite, products } = foundRow(
    await db.query.organizations.findFirst({
      columns: {},
      where: { id: organizationId },
      with: {
        brandPages: { columns: { id: true, language: true } },
        brandSite: { columns: { color: true, languages: true } },
        products: {
          columns: { id: true, imageUrl: true, name: true },
          orderBy: PRODUCT_ORDER,
          where: { archivedAt: { isNull: true } },
        },
      },
    }),
  );

  const offered = brandSite?.languages ?? [];
  const languages = offered.filter((code) => brandPages.some((page) => page.language === code));
  const language = languages.find((code) => code === asked) ?? languages[0] ?? "en";

  return {
    color: brandSite?.color ?? null,
    language,
    /** The languages the page is written in, the main one first. */
    languages,
    /** The page in this language, which an order of its courses, topics or products names. */
    pageId: brandPages.find((page) => page.language === language)?.id ?? null,
    /** What the company offers, in the page's order. */
    products,
  };
}

export type TeamPage = Awaited<ReturnType<typeof readPage>>;

/**
 * The page someone on its team is changing, in the language they asked for or in its main one. Its
 * caller is a private cached read, which this tags with the page.
 */
export async function openTeamPage({
  asked,
  company,
}: {
  asked?: string;
  company?: string;
}): Promise<BrandRefusal | { organizationId: string; page: TeamPage; status: "ready" }> {
  const reader = await getBrandReader(company);

  if (reader.status !== "ready") {
    return reader;
  }

  const { organizationId } = reader;
  cacheTag(siteTag(organizationId));
  return { organizationId, page: await readPage({ asked, organizationId }), status: "ready" };
}
