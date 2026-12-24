import "server-only";
import { z } from "zod";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { findOnPage, listNumbers } from "./quoted-words";
import promptTemplate from "./read-document-points.prompt.md";
import { type TeamsTaskOptions, runTeamsTask } from "./run-teams-task";

/**
 * Not measured on its own cases yet. Luna leads the closest measured job, `find-changed-lessons`, which reads the
 * same pages for the same people.
 */
const CHAIN = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

const schema = z.object({
  points: z.array(z.object({ isAboutNeed: z.boolean(), page: z.int(), words: z.string() })),
});

export type DocumentPoint = {
  /** False for a rule about something else, which whoever reads the course can leave out with the others like it. */
  isAboutNeed: boolean;
  /** Its position in `pages`. */
  page: number;
  /** Exactly as the page says it. */
  words: string;
};

export type ReadDocumentPointsParams = TeamsTaskOptions & {
  /** What the course is for. */
  need: string;
  pages: readonly { text: string; title: string }[];
};

type Read = Awaited<ReturnType<typeof read>>;

function formatPages(pages: ReadDocumentPointsParams["pages"]): string {
  return pages
    .map(({ text, title }, index) => `<page number="${index + 1}" of="${title}">\n${text}\n</page>`)
    .join("\n");
}

/** A line, or up to a mark that ends one. "2.5" and "9:30" hold no end. */
const SENTENCE_END = /\n|(?<=[.!?。！？])(?!\d)/u;

/** Sentences with a number that no point holds. An amount, a day or a limit is the rule most often dropped. */
function listNumbersMissed({
  pages,
  points,
}: {
  pages: ReadDocumentPointsParams["pages"];
  points: readonly DocumentPoint[];
}): string[] {
  return pages.flatMap(({ text }, page) => {
    const kept = points
      .filter((point) => point.page === page)
      .map(({ words }) => words)
      .join("\n");

    return text
      .split(SENTENCE_END)
      .map((sentence) => sentence.trim())
      .filter((sentence) => {
        const numbers = listNumbers(sentence);
        return numbers.some((number) => !kept.includes(number));
      });
  });
}

function withoutRepeats(points: readonly DocumentPoint[]): DocumentPoint[] {
  return [...new Map(points.map((point) => [`${point.page}:${point.words}`, point])).values()];
}

async function read({
  missed,
  params,
}: {
  missed: readonly string[];
  params: ReadDocumentPointsParams;
}) {
  const { need, pages, ...options } = params;

  const { output, ...run } = await runTeamsTask({
    chain: CHAIN,
    input: {
      NEED: need,
      PAGES: formatPages(pages),
      ...(missed.length > 0 && { PASSED_OVER: missed.map((line) => `- ${line}`).join("\n") }),
    },
    options,
    schema,
    systemPrompt: selectPromptVariants({
      template: promptTemplate,
      variants: { passedOver: missed.length > 0 },
    }),
    task: "read-document-points",
  });

  const points = output.points.flatMap(({ isAboutNeed, page, words }): DocumentPoint[] => {
    const text = pages[page - 1]?.text;
    const found = text === undefined ? null : findOnPage({ page: text, words });
    return found ? [{ isAboutNeed, page: page - 1, words: found }] : [];
  });

  return { ...run, data: { points: withoutRepeats(points) } };
}

/**
 * Every rule some pages hold, in their own words. Words a page doesn't have are dropped, and the pages are read
 * once more when a sentence with a number in it was passed over.
 */
export async function readDocumentPoints(params: ReadDocumentPointsParams) {
  const { pages } = params;
  const findMissed = ({ data }: Read) => listNumbersMissed({ pages, points: data.points });

  return draftAgainWhenFlawed<Read>({
    countProblems: (draft) => findMissed(draft).length,
    draft: (previous) => read({ missed: previous ? findMissed(previous) : [], params }),
  });
}
