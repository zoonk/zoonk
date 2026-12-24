import { getOpenGraphPieces } from "@zoonk/learner-web/lib/open-graph/word-break";
import { getContentLocale } from "@zoonk/utils/locale";

/** A title as a poster draws it: its second half in the accent, on a line of its own. */
export type ShareCardTitle = { accent?: string; lead: string };

const MARKED = /^(?<lead>.+)<em>(?<accent>.+)<\/em>$/su;
const CLAUSES = /^(?<lead>.+?(?:[:,;.?!]\s|[：、，。？！]))\s*(?<accent>\S.*)$/su;
const LAST_MARK = /[\p{P}\s]*$/u;

/** An article before the name, such as "A", "Ein" or "Un", still opens the line with it. */
const LONGEST_ARTICLE = 5;

/** Keeps a message's `<em>` through `t.markup`, for `splitMarkedTitle` to read. */
export const keepEm = (chunks: string) => `<em>${chunks}</em>`;

function toTitle({ accent = "", lead }: { accent?: string; lead: string }): ShareCardTitle {
  return { accent: accent.trim() || undefined, lead: lead.trim() };
}

/** A headline whose message marks its second half; one marked elsewhere stays whole. */
export function splitMarkedTitle(title: string): ShareCardTitle {
  const { accent, lead } = MARKED.exec(title)?.groups ?? {};
  return toTitle(lead ? { accent, lead } : { lead: title.replaceAll(/<\/?em>/gu, "") });
}

/** Where the phrase that opens `text` with a name ends, so a particle stays with its word. */
function getOpeningEnd({
  language,
  length,
  text,
}: {
  language: string;
  length: number;
  text: string;
}): number {
  if (getContentLocale(language) !== "ja") {
    return text.indexOf(" ", length);
  }

  return getOpenGraphPieces({ language, text }).reduce(
    (end, piece) => (end < length ? end + piece.length : end),
    0,
  );
}

/**
 * A plain line in two: where its first clause ends ("Exam prep: | where do I even start?"), or at
 * the page's own name when the line opens or ends with it ("Mock exams | timed like the real one.").
 * A line with neither stays whole.
 */
export function splitPromise({
  language,
  name,
  promise,
}: {
  language: string;
  name: string;
  promise: string;
}): ShareCardTitle {
  const { accent, lead } = CLAUSES.exec(promise)?.groups ?? {};

  if (lead) {
    return toTitle({ accent, lead });
  }

  const line = promise.toLocaleLowerCase(language);
  const said = name.toLocaleLowerCase(language);

  const at = line.indexOf(said);

  if (at !== -1 && at <= LONGEST_ARTICLE) {
    const end = getOpeningEnd({ language, length: at + name.length, text: promise });

    return toTitle(
      end > 0 ? { accent: promise.slice(end), lead: promise.slice(0, end) } : { lead: promise },
    );
  }

  if (line.replace(LAST_MARK, "").endsWith(said)) {
    const start = line.lastIndexOf(said);
    // Korean can write the name inside a longer word (글쓰기), which stays whole.
    const wordStart =
      getContentLocale(language) === "ja" ? start : line.lastIndexOf(" ", start) + 1;

    return toTitle({ accent: promise.slice(wordStart), lead: promise.slice(0, wordStart) });
  }

  return toTitle({ lead: promise });
}
