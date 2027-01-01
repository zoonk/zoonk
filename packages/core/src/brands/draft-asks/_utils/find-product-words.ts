import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { safeParseStepContent } from "../../../library/steps/contract/step-contract";

/** Room for a company's own words without burying the lesson they're for. */
const MOST_WORDS = 20_000;
const MOST_LESSONS = 20;
const MOST_PAGES = 8;
const PAGE_WORDS = 3000;

/**
 * What the company itself says in a language, where the names its product uses in it are: its
 * products' lines, its published lessons and its help. The team's own documents stay out, since
 * anyone reads the lesson.
 */
export async function findProductWords(
  { language, organizationId }: { language: string; organizationId: string },
  client: TransactionClient = db,
): Promise<string> {
  const [products, lessons, pages] = await Promise.all([
    client.query.products.findMany({
      columns: { name: true },
      orderBy: { id: "asc" },
      where: { archivedAt: { isNull: true }, organizationId },
      with: { words: { columns: { line: true }, where: { language } } },
    }),
    client.query.lessons.findMany({
      columns: { title: true },
      limit: MOST_LESSONS,
      orderBy: { id: "desc" },
      where: { language, organizationId, ownerId: { isNull: true }, visibility: "public" },
      with: {
        steps: {
          columns: { content: true },
          orderBy: { position: "asc" },
          where: { ...CURRENT_STEPS, kind: "explanation" },
        },
      },
    }),
    client.query.brandDocumentSources.findMany({
      columns: {},
      limit: MOST_PAGES,
      orderBy: { sourceId: "desc" },
      where: {
        document: { archivedAt: { isNull: true }, audience: "public", organizationId },
        source: { language },
      },
      with: { source: { columns: { extractedText: true, title: true } } },
    }),
  ]);

  return [
    ...products.flatMap(({ name, words }) => words.map(({ line }) => `${name}: ${line}`)),
    ...lessons.flatMap(({ steps, title }) => [
      title,
      ...steps.flatMap(
        ({ content }) => safeParseStepContent("explanation", content).data?.text ?? [],
      ),
    ]),
    ...pages.flatMap(({ source }) => [
      source.title,
      (source.extractedText ?? "").slice(0, PAGE_WORDS),
    ]),
  ]
    .join("\n")
    .slice(0, MOST_WORDS)
    .trim();
}
