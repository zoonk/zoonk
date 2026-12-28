import { db, foundRow } from "@zoonk/db";
import { PRODUCT_ORDER } from "../products/product-order";

/** A company's page in the language its team is changing, or in its main one. */
export async function readTeamPage({
  asked,
  organizationId,
}: {
  asked?: string;
  organizationId: string;
}) {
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

export type TeamPage = Awaited<ReturnType<typeof readTeamPage>>;
