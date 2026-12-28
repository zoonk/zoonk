import "server-only";
import { describeProduct } from "@zoonk/ai/tasks/brands/describe-product";
import { type AcademyLine, translateAcademy } from "@zoonk/ai/tasks/brands/translate-academy";
import { asc, db, foundRow, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { formatAcademySources, gatherAcademyMaterial } from "../academy/academy-material";
import { getZoonkCourseWhere } from "../directory/_utils/zoonk-courses";
import { holdsPassage, isTrueLine } from "../pages/brand-page-claims";
import { sitePageTags } from "../sites/get-site";
import { listPageLanguages } from "./page-languages";
import { saveFirstUses, saveProductWords } from "./save-product-words";

/** What the model reads of the pages about the product itself, before what else the company says. */
const OWN_PAGE_CHARACTERS = 15_000;
const MAX_CHARACTERS = 45_000;

function loadProduct(productId: string) {
  return db.query.products
    .findFirst({
      columns: { description: true, id: true, name: true, organizationId: true },
      where: { archivedAt: { isNull: true }, id: productId },
      with: {
        organization: { columns: { name: true } },
        uses: { orderBy: (row) => [asc(row.position), asc(row.id)], with: { words: true } },
        words: true,
      },
    })
    .then((row) => row ?? null);
}

type Product = NonNullable<Awaited<ReturnType<typeof loadProduct>>>;

/** A language the company wrote itself is whole as it left it. */
function isWritten({ uses, words }: Pick<Product, "uses" | "words">, language: string): boolean {
  const said = words.find((row) => row.language === language);

  return (
    said !== undefined &&
    (said.about !== null || said.editedAt !== null) &&
    uses.every((use) => use.words.some((row) => row.language === language))
  );
}

export type ProductWork =
  | { kind: "describe" }
  /** The languages to write from what's said in `from`. */
  | { from: string; kind: "translate"; languages: string[] };

/**
 * Internal workflow bridge. Nothing said of the product yet is written from the company's pages, in
 * every language at once. Later languages follow what it says by then, the company's edits too.
 */
export async function findProductWork(productId: string): Promise<ProductWork | null> {
  const product = await loadProduct(productId);
  const languages = product ? await listPageLanguages(product.organizationId) : [];

  if (!product || languages.length === 0) {
    return null;
  }

  const { uses, words } = product;

  if (uses.length === 0 && words.every(({ about }) => about === null)) {
    return { kind: "describe" };
  }

  const missing = languages.filter((language) => !isWritten(product, language));
  const from = languages.find((language) => isWritten(product, language));
  return from && missing.length > 0 ? { from, kind: "translate", languages: missing } : null;
}

/** The product's own pages first, then what else the company publishes for its customers. */
async function readPages({ id, organizationId }: Product): Promise<string> {
  const [{ docsSource, websiteSource }, { sources }] = await Promise.all([
    db.query.products
      .findFirst({
        columns: { id: true },
        where: { id },
        with: {
          docsSource: { columns: { extractedText: true, id: true, visibility: true } },
          websiteSource: { columns: { extractedText: true, id: true, visibility: true } },
        },
      })
      .then(foundRow),
    gatherAcademyMaterial(organizationId),
  ]);

  const own = [websiteSource, docsSource].flatMap((source) =>
    source?.extractedText && source.visibility === "public"
      ? [{ id: source.id, text: source.extractedText.slice(0, OWN_PAGE_CHARACTERS) }]
      : [],
  );

  const rest = sources.filter(({ sourceId }) => !own.some((source) => source.id === sourceId));

  return [...new Set(own.map(({ text }) => text)), formatAcademySources(rest)]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MAX_CHARACTERS);
}

/** The topics that hold a course about this product, but for how to use it, which has its own place. */
async function listTaughtTopics({
  language,
  product: { id, organizationId },
}: {
  language: string;
  product: Product;
}) {
  const topics = await db.query.brandTopics.findMany({
    orderBy: (row) => [asc(row.position), asc(row.id)],
    where: { organizationId },
    with: {
      courses: {
        columns: { title: true },
        orderBy: { id: "asc" },
        where: {
          OR: [
            { academyCourse: { hiddenAt: { isNull: true }, kind: "idea", productId: id } },
            { AND: [getZoonkCourseWhere(), { productId: id }] },
          ],
          archivedAt: { isNull: true },
        },
      },
      words: true,
    },
  });

  return topics.flatMap(({ courses, id: topicId, words }) => {
    const name = (words.find((said) => said.language === language) ?? words[0])?.name;

    return name && courses.length > 0
      ? [{ courses: courses.map(({ title }) => title), id: topicId, name }]
      : [];
  });
}

function listOthers({ id, organizationId }: Product) {
  return db.query.products.findMany({
    columns: { name: true },
    orderBy: { id: "asc" },
    where: { archivedAt: { isNull: true }, id: { ne: id }, organizationId },
  });
}

type Run = { productId: string; runId: string };

/**
 * Internal workflow bridge. What a product is and what people do with it, from the pages about it.
 * Every use has to rest on a passage they hold, and a line that won't stay true isn't kept.
 */
export async function describeProductWords({ productId, runId }: Run): Promise<void> {
  const product = await loadProduct(productId);

  if (!product) {
    return;
  }

  const { organization, organizationId } = product;
  const languages = await listPageLanguages(organizationId);
  const [language] = languages;

  if (!language) {
    return;
  }

  const [pages, topics, others] = await Promise.all([
    readPages(product),
    listTaughtTopics({ language, product }),
    listOthers(product),
  ]);

  if (!pages) {
    return;
  }

  const known = product.words.find((said) => said.language === language)?.line;

  const { data } = await describeProduct({
    analytics: { traceId: runId },
    company: organization.name,
    languages,
    others: others.map(({ name }) => name),
    pages,
    product: { line: known ?? product.description, name: product.name },
    topics: topics.map(({ courses, name }) => ({ courses, name })),
  });

  const isTrue = (line: string) => line !== "" && isTrueLine({ line, pages });

  const uses = data.uses.filter(
    ({ quote, words }) =>
      holdsPassage(pages, quote) &&
      Object.values(words).every(({ line, title }) => isTrue(line) && isTrue(title)),
  );

  await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    await saveProductWords(
      tx,
      Object.entries(data.words).flatMap(([code, { about, line }]) =>
        isTrue(line)
          ? [{ about: isTrue(about) ? about : null, language: code, line, productId }]
          : [],
      ),
    );

    await saveFirstUses(tx, {
      productId,
      uses: uses.map(({ topic, words }) => ({
        topicId: topic === null ? null : (topics[topic]?.id ?? null),
        words,
      })),
    });
  });

  revalidateCourseContent(sitePageTags(organizationId));
}

/** What the product says in one language, line by line, in an order both languages share. */
function toLines({ from, product }: { from: string; product: Product }) {
  const said = product.words.find(({ language }) => language === from);

  const uses = product.uses.flatMap((use) => {
    const words = use.words.find(({ language }) => language === from);
    return words ? [{ line: words.line, title: words.title, useId: use.id }] : [];
  });

  const lines: AcademyLine[] = [
    { kind: "product", text: said?.line ?? product.description },
    ...(said?.about ? [{ kind: "about" as const, text: said.about }] : []),
    ...uses.flatMap(({ line, title }): AcademyLine[] => [
      { kind: "use", text: title },
      ...(line ? [{ kind: "useLine" as const, text: line }] : []),
    ]),
  ];

  return { hasAbout: Boolean(said?.about), lines, uses };
}

/** Internal workflow bridge. What a product's page says already, in one more language. */
export async function translateProductWords({
  from,
  language,
  productId,
  runId,
}: Run & { from: string; language: string }): Promise<void> {
  const product = await loadProduct(productId);

  if (!product || isWritten(product, language)) {
    return;
  }

  const { organization, organizationId } = product;
  const { hasAbout, lines, uses } = toLines({ from, product });

  const { data } = await translateAcademy({
    analytics: { traceId: runId },
    company: organization.name,
    language,
    lines,
  });

  const [line = "", ...rest] = data.lines;
  const [about, useTexts] = hasAbout ? [rest[0] ?? null, rest.slice(1)] : [null, rest];

  const words = uses.map((use, index) => {
    const start = uses.slice(0, index).reduce((sum, before) => sum + (before.line ? 2 : 1), 0);

    return {
      language,
      line: use.line ? (useTexts[start + 1] ?? null) : null,
      title: useTexts[start] ?? "",
      useId: use.useId,
    };
  });

  await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);
    await saveProductWords(tx, [{ about, language, line, productId }]);

    const kept = await tx.query.productUses.findMany({
      columns: { id: true },
      where: { productId },
    });

    const rows = words.filter(({ useId }) => kept.some(({ id }) => id === useId));

    if (rows.length > 0) {
      await tx.insert(tables.productUseWords).values(rows).onConflictDoNothing();
    }
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
