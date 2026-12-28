import "server-only";
import { type AcademyLine, translateAcademy } from "@zoonk/ai/tasks/brands/translate-academy";
import { db, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { owePageAcademy } from "../academy/owe-academy";
import { type ProductLine, writeProductLines } from "../products/product-lines";
import { PRODUCT_ORDER } from "../products/product-order";
import { sitePageTags } from "../sites/get-site";
import { oweProductWords, oweTopics } from "../words/owe-words";
import { type PageRun } from "./generation";

/** The page as its main language says it. Null unless this language was turned on and isn't written. */
async function findMainPage({ language, organizationId }: PageRun) {
  const site = await db.query.brandSites.findFirst({
    where: {
      claimedAt: { isNotNull: true },
      languages: { arrayContains: [language] },
      organizationId,
      removedAt: { isNull: true },
      state: "ready",
    },
    with: {
      organization: {
        with: {
          brandPages: true,
          products: {
            columns: { id: true },
            orderBy: PRODUCT_ORDER,
            where: { archivedAt: { isNull: true } },
            with: { words: { columns: { language: true, line: true } } },
          },
        },
      },
    },
  });

  const pages = site?.organization.brandPages ?? [];
  const main = pages.find((page) => page.language === site?.languages[0]);

  return site && main && !pages.some((page) => page.language === language)
    ? {
        company: site.organization.name,
        page: main,
        products: site.organization.products.flatMap(({ id, words }) => {
          const line = words.find((said) => said.language === main.language)?.line;
          return line ? [{ line, productId: id }] : [];
        }),
      }
    : null;
}

export type TranslatedPage = {
  example: string;
  line: string | null;
  products: ProductLine[];
  provenance: LibraryProvenance;
};

/** Internal workflow bridge. What the page says about the company and its products, in one more language. */
export async function translatePage(run: PageRun): Promise<TranslatedPage | null> {
  const found = await findMainPage(run);

  if (!found) {
    return null;
  }

  const { company, page, products } = found;

  const lines: AcademyLine[] = [
    ...(page.line ? [{ kind: "page" as const, text: page.line }] : []),
    ...(page.example ? [{ kind: "example" as const, text: page.example }] : []),
    ...products.map(({ line }) => ({ kind: "product" as const, text: line })),
  ];

  const { data, provenance } = await translateAcademy({
    analytics: { traceId: run.runId },
    company,
    language: run.language,
    lines,
  });

  const textOf = (kind: AcademyLine["kind"]) =>
    data.lines.filter((_, index) => lines[index]?.kind === kind);

  const [line = null] = textOf("page");
  const [example = ""] = textOf("example");
  const productTexts = textOf("product");

  return {
    example,
    line,
    products: products.map((product, index) => ({
      ...product,
      line: productTexts[index] ?? product.line,
    })),
    provenance,
  };
}

/** Internal workflow bridge. The courses written or owed in the main language are owed in this one. */
export async function publishTranslatedPage({
  language,
  organizationId,
  translated: { products, provenance, ...words },
}: PageRun & { translated: TranslatedPage }): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(tables.brandPages)
      .values({ ...toProvenanceData(provenance), ...words, language, organizationId })
      .onConflictDoNothing();

    await writeProductLines(tx, { language, lines: products });

    await owePageAcademy(tx, { organizationId });
    await oweTopics(tx, organizationId);
    await oweProductWords(tx, { archivedAt: { isNull: true }, organizationId });
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
