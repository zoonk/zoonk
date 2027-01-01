import "server-only";
import {
  type BrandPageLine,
  translateBrandPage,
} from "@zoonk/ai/tasks/brands/translate-brand-page";
import { asc, db, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { normalizeString } from "@zoonk/utils/string";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { type ProductLine, writeProductLines } from "../products/product-lines";
import { PRODUCT_ORDER } from "../products/product-order";
import { sitePageTags } from "../sites/get-site";
import { type PageRun } from "./generation";

/** The page as its main language says it. Null unless this language was turned on and isn't written. */
async function findMainPage({ language, organizationId }: PageRun) {
  const site = await db.query.brandSites.findFirst({
    where: {
      claimedAt: { isNotNull: true },
      languages: { arrayContains: [language] },
      organizationId,
      removedAt: { isNull: true },
      state: { in: ["draft", "ready"] },
    },
    with: {
      organization: {
        with: {
          brandPages: true,
          brandTopics: {
            columns: { id: true },
            orderBy: (row) => [asc(row.position), asc(row.id)],
            with: { words: true },
          },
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
        topics: site.organization.brandTopics.flatMap(({ id, words }) => {
          const name = words.find((said) => said.language === main.language)?.name;
          const isNamed = words.some((said) => said.language === language);
          return name && !isNamed ? [{ name, topicId: id }] : [];
        }),
      }
    : null;
}

export type TranslatedPage = {
  line: string | null;
  products: ProductLine[];
  provenance: LibraryProvenance;
  topics: { name: string; topicId: string }[];
};

/**
 * Internal workflow bridge. The page's own few words in one more language: its line, each product's
 * and its topics' names, never a lesson.
 */
export async function translatePage(run: PageRun): Promise<TranslatedPage | null> {
  const found = await findMainPage(run);

  if (!found) {
    return null;
  }

  const { company, page, products, topics } = found;

  const lines: BrandPageLine[] = [
    ...(page.line ? [{ kind: "page" as const, text: page.line }] : []),
    ...products.map(({ line }) => ({ kind: "product" as const, text: line })),
    ...topics.map(({ name }) => ({ kind: "topic" as const, text: name })),
  ];

  const { data, provenance } = await translateBrandPage({
    analytics: { traceId: run.runId },
    company,
    language: run.language,
    lines,
  });

  const textOf = (kind: BrandPageLine["kind"]) =>
    data.lines.filter((_, index) => lines[index]?.kind === kind);

  const [line = null] = textOf("page");
  const productTexts = textOf("product");
  const topicTexts = textOf("topic");

  return {
    line,
    products: products.map((product, index) => ({
      ...product,
      line: productTexts[index] ?? product.line,
    })),
    provenance,
    topics: topics.map((topic, index) => ({ ...topic, name: topicTexts[index] ?? topic.name })),
  };
}

/** Internal workflow bridge. A topic the company removed or named meanwhile stays as it left it. */
export async function publishTranslatedPage({
  language,
  organizationId,
  translated: { line, products, provenance, topics },
}: PageRun & { translated: TranslatedPage }): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });

    await tx
      .insert(tables.brandPages)
      .values({ ...toProvenanceData(provenance), language, line, organizationId })
      .onConflictDoNothing();

    await writeProductLines(tx, { language, lines: products });

    const kept = await tx.query.brandTopics.findMany({
      columns: { id: true },
      where: { organizationId },
      with: { words: { columns: { name: true }, where: { language } } },
    });

    const taken = new Set(
      kept.flatMap(({ words }) => words.map(({ name }) => normalizeString(name))),
    );

    const names = topics.filter(
      ({ name, topicId }) =>
        kept.some(({ id, words }) => id === topicId && words.length === 0) &&
        !taken.has(normalizeString(name)),
    );

    if (names.length > 0) {
      await tx
        .insert(tables.brandTopicWords)
        .values(names.map((said) => ({ ...said, language })))
        .onConflictDoNothing();
    }
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
