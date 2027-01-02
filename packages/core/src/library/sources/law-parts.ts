import { CJK_NUMERALS, type LawArticleText, splitLawArticles, toLines } from "./law-articles";

const PART_WORDS = [
  "Livro|Título|Capítulo|Seção|Subseção|Parte|Libro|Sección|Subsección",
  "Book|Title|Chapter|Subchapter|Part|Subpart|Division|Section",
  "Livre|Titre|Chapitre|Sous-section|Partie|Titolo|Capo|Sezione",
  "Buch|Teil|Abschnitt|Unterabschnitt|Titel|Kapitel|Dział|Rozdział|Oddział",
].join("|");

/** "Seção VIII" and "CHAPTER 2 - Scope". A digit after the numeral is a footnote's mark. */
const PART_LINE = new RegExp(
  String.raw`^[^\p{L}\d]*(?:(?:${PART_WORDS})\s+(?:[IVXLCDM]+|\d+|[A-Z]|[ÚU]NIC[OA])(?:[-–][A-Z])?[\dºª°.]{0,3}(?:\s*$|\s*[-–—.:]|\s+(?<title>\p{L}))|第[\d${CJK_NUMERALS}]+[編章節款])`,
  "iu",
);

const CLOSED_LINE = /[.;:]$/u;

/** A heading and its notes sit in the last lines before the article they open. */
const HEADING_LINES = 12;

/** "Seção II do Capítulo III", inside an article's own words, only refers to a part. */
function opensPart(line: string): boolean {
  const match = PART_LINE.exec(line);
  const title = match?.groups?.title;

  return match !== null && (title === undefined || title === title.toUpperCase());
}

/** "Seção VII", whose title is on a later line, sometimes after an amendment's note. */
function isUntitled(line: string): boolean {
  return opensPart(line) && line.split(/\s+/u).length <= 2;
}

/** The headings that open the next article's parts, each with the lines its title runs over. */
function findNextHeading(text: string): string {
  const heading: string[] = [];

  toLines(text)
    .slice(-HEADING_LINES)
    .reduce((isOpen, line) => {
      const isClosed = CLOSED_LINE.test(line);

      if (!opensPart(line) && (isClosed || !isOpen)) {
        return isOpen && isUntitled(heading.at(-1) ?? "");
      }

      heading.push(line);
      return !isClosed;
    }, false);

  return heading.join(" ");
}

function listParts({ articles, text }: { articles: readonly LawArticleText[]; text: string }) {
  const beforeFirst = text.slice(0, text.indexOf(articles[0]?.text ?? ""));

  const starts = articles.flatMap((_, index) => {
    const heading = findNextHeading(articles[index - 1]?.body ?? beforeFirst);
    return heading ? [{ heading, index }] : [];
  });

  return starts.map(({ heading, index }, position) => ({
    first: articles[index]?.heading ?? "",
    heading,
    last: articles[(starts[position + 1]?.index ?? articles.length) - 1]?.heading ?? "",
  }));
}

/** A law this short is read whole: its articles say more than its parts' titles. */
const SHORT_LAW_CHARACTERS = 12_000;

const OPENING_CHARACTERS = 120;

/** What the openings of a law with no parts may take, shared among all its articles. */
const MAX_OPENINGS_CHARACTERS = 30_000;

/**
 * What a law holds, short enough to plan lessons from: a short one's whole text, a longer one's
 * table of parts ("Seção VIII Da Ordem dos Serviços: Art. 87 – Art. 91"), or how each article opens
 * in one with no parts. Empty for a long text not written in articles.
 */
export function describeLawContents(text: string): string {
  if (text.length <= SHORT_LAW_CHARACTERS) {
    return text;
  }

  const articles = splitLawArticles(text);
  const parts = listParts({ articles, text });

  if (parts.length > 0) {
    return parts.map(({ first, heading, last }) => `${heading}: ${first} – ${last}`).join("\n");
  }

  const opening = Math.min(
    OPENING_CHARACTERS,
    Math.floor(MAX_OPENINGS_CHARACTERS / Math.max(articles.length, 1)),
  );

  return articles
    .map((article) => article.text.replaceAll(/\s+/gu, " ").slice(0, opening))
    .join("\n");
}
