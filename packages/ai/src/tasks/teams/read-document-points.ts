import "server-only";
import { z } from "zod";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { findOnPage, listNumbers } from "./quoted-words";
import promptTemplate from "./read-document-points.prompt.md";
import { type TeamsTaskOptions, runTeamsTask } from "./run-teams-task";

/**
 * On three public policies and a page with no rule (24 Dec 2026), Luna listed all 90 rules at $1.59/1k and Haiku 5.5
 * lost 2 at $3.95/1k. Neither wrote down an order planted on a page.
 */
const CHAIN = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

/* oxlint-disable sort-keys -- Models write fields in this order: where a sentence starts comes before its item. */
const schema = z.object({
  points: z.array(
    z.object({
      page: z.int(),
      opening: z.string().nullable(),
      words: z.string(),
      isAboutNeed: z.boolean(),
    }),
  ),
});
/* oxlint-enable sort-keys */

export type DocumentPoint = {
  /** False for a rule about something else, which whoever reads the course can leave out with the others like it. */
  isAboutNeed: boolean;
  /** Its position in `pages`. */
  page: number;
  /** Exactly as the page says it. An item of a list carries the words its sentence starts with, before a "…". */
  words: string;
};

export type ReadDocumentPointsParams = TeamsTaskOptions & {
  /** What the course is for. */
  need: string;
  pages: readonly { text: string; title: string }[];
};

function formatPages(
  pages: ReadDocumentPointsParams["pages"],
  isRead: (page: number) => boolean,
): string {
  return pages
    .flatMap(({ text, title }, index) =>
      isRead(index) ? [`<page number="${index + 1}" of="${title}">\n${text}\n</page>`] : [],
    )
    .join("\n");
}

/** Between the start of a sentence and one item of the list that ends it. */
const GAP = " … ";

/** A line, or up to a mark that ends one. "2.5" and "9:30" hold no end. */
const SENTENCE_END = /\n|(?<=[.!?。！？])(?!\d)/u;

/** Sentences with a number that no point holds. An amount, a day or a limit is the rule most often dropped. */
function listPassedOver({
  pages,
  points,
}: {
  pages: ReadDocumentPointsParams["pages"];
  points: readonly DocumentPoint[];
}): { line: string; page: number }[] {
  return pages.flatMap(({ text }, page) => {
    const kept = new Set(
      points.filter((point) => point.page === page).flatMap(({ words }) => listNumbers(words)),
    );

    return text
      .split(SENTENCE_END)
      .map((sentence) => sentence.trim())
      .filter((sentence) => listNumbers(sentence).some((number) => !kept.has(number)))
      .map((line) => ({ line, page }));
  });
}

/** Two readings can give the same rule whole and in parts, and the whole one says it all. */
function isPartOfAnother(point: DocumentPoint, points: readonly DocumentPoint[]): boolean {
  return points.some(
    ({ page, words }) =>
      page === point.page &&
      words !== point.words &&
      point.words.split(GAP).every((part) => words.includes(part)),
  );
}

/** In the order of the pages, each once. */
function inOrder({
  pages,
  points,
}: {
  pages: ReadDocumentPointsParams["pages"];
  points: readonly DocumentPoint[];
}): DocumentPoint[] {
  const position = ({ page, words }: DocumentPoint) =>
    pages[page]?.text.indexOf(words.split(GAP).at(-1) ?? "") ?? 0;

  return [...new Map(points.map((point) => [`${point.page}:${point.words}`, point])).values()]
    .filter((point) => !isPartOfAnother(point, points))
    .toSorted((one, other) => one.page - other.page || position(one) - position(other));
}

async function read({
  params: { need, pages, ...options },
  passedOver,
}: {
  params: ReadDocumentPointsParams;
  passedOver: ReturnType<typeof listPassedOver>;
}) {
  const again = new Set(passedOver.map(({ page }) => page));

  const { output, ...run } = await runTeamsTask({
    chain: CHAIN,
    input: {
      NEED: need,
      PAGES: formatPages(pages, (page) => again.size === 0 || again.has(page)),
      ...(passedOver.length > 0 && {
        PASSED_OVER: passedOver.map(({ line, page }) => `- page ${page + 1}: ${line}`).join("\n"),
      }),
    },
    options,
    schema,
    systemPrompt: selectPromptVariants({
      template: promptTemplate,
      variants: { passedOver: passedOver.length > 0 },
    }),
    task: "read-document-points",
  });

  const points = output.points.flatMap(({ isAboutNeed, opening, page, words }): DocumentPoint[] => {
    const text = pages[page - 1]?.text ?? "";
    const found = findOnPage({ page: text, words });
    const start = opening && findOnPage({ page: text, words: opening });

    return found
      ? [{ isAboutNeed, page: page - 1, words: start ? `${start}${GAP}${found}` : found }]
      : [];
  });

  return { ...run, points };
}

/**
 * Every rule some pages hold, in their own words. Words a page doesn't have are dropped, and the sentences with a
 * number in them that were passed over are asked about once more, on their own.
 */
export async function readDocumentPoints(params: ReadDocumentPointsParams) {
  const { pages } = params;
  const { points, ...run } = await read({ params, passedOver: [] });
  const passedOver = listPassedOver({ pages, points });
  const more = passedOver.length > 0 ? await read({ params, passedOver }) : null;

  return {
    ...run,
    data: { points: inOrder({ pages, points: [...points, ...(more?.points ?? [])] }) },
  };
}
