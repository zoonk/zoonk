import { splitLawArticles, toArticleLabel } from "./law-articles";

const OPENING_CHARACTERS = 90;
const HEADING_CHARACTERS = 120;

/** "CAPÍTULO III", whose title is often on the next line. */
const SHORT_HEADING_CHARACTERS = 25;

const PART_HEADING =
  /^(?:livro|parte|t[ií]tulo|cap[ií]tulo|se[cç][aã]o|secci[oó]n|subse[cç][aã]o|book|part|title|chapter|subchapter|division|buch|teil|titel|kapitel|abschnitt|livre|partie|titre|chapitre|section|libro|capo|sezione)\s+[\divxlc]+/iu;

type LawIndex = {
  /** Each numbered line's article, in the index's order. */
  labels: string[];
  text: string;
};

function toLines(text: string): string[] {
  return text
    .split(/[\n\f]/u)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** An article's text runs into the headings of the parts that start after it. */
function splitNextHeadings(text: string): { headings: string[]; own: string } {
  const lines = toLines(text);
  const start = lines.findIndex((line, position) => position > 0 && PART_HEADING.test(line));

  if (start === -1) {
    return { headings: [], own: lines.join(" ") };
  }

  const headings = lines.flatMap((line, position) => {
    const next = lines[position + 1] ?? "";

    if (position < start || !PART_HEADING.test(line)) {
      return [];
    }

    const title = line.length < SHORT_HEADING_CHARACTERS && !PART_HEADING.test(next) ? next : "";
    return [`# ${line} ${title}`.slice(0, HEADING_CHARACTERS).trim()];
  });

  return { headings, own: lines.slice(0, start).join(" ") };
}

function toOpening(text: string): string {
  return text
    .replace(/^[\s.:–-]+/u, "")
    .replaceAll(/\s+/gu, " ")
    .slice(0, OPENING_CHARACTERS)
    .trim();
}

/** One numbered line per article under its part's heading; null for a text not written in articles. */
export function buildLawIndex(text: string): LawIndex | null {
  const articles = Map.groupBy(splitLawArticles(text), (article) => toArticleLabel(article));

  if (articles.size === 0) {
    return null;
  }

  const lines = [...articles].flatMap(([label, wordings], index) => {
    const split = wordings.map((wording) => splitNextHeadings(wording.body));

    // Some sites keep an article's revoked wording before the one in force.
    const current = split.at(-1)?.own ?? "";

    return [
      `${index + 1}. ${label}: ${toOpening(current)}`,
      ...split.flatMap(({ headings }) => headings),
    ];
  });

  return { labels: [...articles.keys()], text: lines.join("\n") };
}
