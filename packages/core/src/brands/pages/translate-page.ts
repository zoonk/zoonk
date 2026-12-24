import "server-only";
import { type AcademyLine, translateAcademy } from "@zoonk/ai/tasks/brands/translate-academy";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { oweAcademy } from "../academy/owe-academy";
import { getProductLines } from "../directory/_utils/page-line";
import { sitePageTags } from "../sites/get-site";
import { type PageRun } from "./generation";

/** The page as its main language says it. Null unless this language was turned on and isn't written. */
async function findMainPage({ language, organizationId }: PageRun) {
  const site = await prisma.brandSite.findUnique({
    include: { organization: { include: { brandPages: true } } },
    where: {
      claimedAt: { not: null },
      languages: { has: language },
      organizationId,
      removedAt: null,
      state: "ready",
    },
  });

  const pages = site?.organization.brandPages ?? [];
  const main = pages.find((page) => page.language === site?.languages[0]);

  return site && main && !pages.some((page) => page.language === language)
    ? { company: site.organization.name, page: main }
    : null;
}

export type TranslatedPage = {
  example: string;
  line: string | null;
  productLines: { line: string; productId: string }[];
  provenance: LibraryProvenance;
};

/** Internal workflow bridge. What the page says about the company and its products, in one more language. */
export async function translatePage(run: PageRun): Promise<TranslatedPage | null> {
  const found = await findMainPage(run);

  if (!found) {
    return null;
  }

  const { company, page } = found;
  const products = getProductLines(page);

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
    productLines: products.map((product, index) => ({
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
  translated: { provenance, ...words },
}: PageRun & { translated: TranslatedPage }): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.brandPage.createMany({
      data: { ...toProvenanceData(provenance), ...words, language, organizationId },
      skipDuplicates: true,
    });

    const products = await tx.product.findMany({
      select: { id: true },
      where: { academyWrites: { some: {} }, archivedAt: null, organizationId },
    });

    await oweAcademy(tx, { organizationId, productIds: products.map((product) => product.id) });
  });

  revalidateCourseContent(sitePageTags(organizationId));
}
