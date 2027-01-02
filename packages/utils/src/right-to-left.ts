const RIGHT_TO_LEFT = new Set(["ar", "arc", "ckb", "dv", "fa", "he", "ps", "sd", "ug", "ur", "yi"]);

export function getTextDirection(language: string): "ltr" | "rtl" {
  return RIGHT_TO_LEFT.has(new Intl.Locale(language).language) ? "rtl" : "ltr";
}

const ISOLATE = "\u2067";
const END_ISOLATE = "\u2069";

/** Stands where a line has something other than text, such as a formula. */
export const LINE_BOX = "\uFFFC";

const RTL = String.raw`[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]`;
const MARK = String.raw`[^\p{L}\p{Cc}\p{Pi}\p{Pf}\p{Ps}\p{Pe}"'${LINE_BOX}]`;

/** `RTL` also holds vowel signs and digits, which `MARK` matches too: a letter alone keeps the two apart. */
const LETTER = String.raw`(?=\p{L})${RTL}`;
const IN_BRACKETS = String.raw`\((?=[^()]*${LETTER})(?:${MARK}|${LETTER})*\)`;

/** Hebrew writes a quote mark inside an acronym (צה"ל). */
const IN_WORD_QUOTE = String.raw`(?<=${RTL})["'](?=${RTL})`;

const PHRASE = new RegExp(
  `${LETTER}(?:${MARK}*(?:${LETTER}|${IN_BRACKETS})|${IN_WORD_QUOTE})*${RTL}*`,
  "gu",
);

const MARKS_BEFORE = new RegExp(
  `(?<open>^|[\\p{Pi}\\p{Pf}\\p{Ps}"'])(?<marks>(?!\\s)${MARK}+)$`,
  "u",
);

const MARKS_AFTER = new RegExp(
  `^(?<marks>${MARK}+)(?<!\\s)(?<close>$|[\\p{Pi}\\p{Pf}\\p{Pe}"'])`,
  "u",
);

const LINE = /[^\n]+/gu;
const HAS_RTL = new RegExp(RTL, "u");
const OTHER_LETTER = new RegExp(`(?!${RTL})\\p{L}`, "u");
const WITHOUT_EDGE_MARKS = new RegExp(`^${RTL}(?:.*${RTL})?$`, "su");

type Span = { end: number; start: number };

/** The marks beside a phrase are its own only when a quote, a bracket or a style closes around them. */
function getPhrases({ edges, line }: { edges: readonly number[]; line: string }): Span[] {
  const isEdge = new Set(edges);

  const phrases = [...line.matchAll(PHRASE)].map(({ 0: phrase, index }) => ({
    end: index + phrase.length,
    start: index,
  }));

  return phrases.map(({ end, start }, index) => {
    const from = Math.max(
      edges.findLast((edge) => edge <= start) ?? 0,
      phrases[index - 1]?.end ?? 0,
    );

    const to = Math.min(
      edges.find((edge) => edge >= end) ?? line.length,
      phrases[index + 1]?.start ?? line.length,
    );

    const before = MARKS_BEFORE.exec(line.slice(from, start))?.groups;
    const after = MARKS_AFTER.exec(line.slice(end, to))?.groups;
    const opens = before && (before.open !== "" || isEdge.has(from));
    const closes = after && (after.close !== "" || isEdge.has(to));

    return {
      end: end + (closes ? (after.marks?.length ?? 0) : 0),
      start: start - (opens ? (before.marks?.length ?? 0) : 0),
    };
  });
}

function getLineSpans({ edges, line }: { edges: readonly number[]; line: string }): Span[] {
  if (!HAS_RTL.test(line)) {
    return [];
  }

  if (OTHER_LETTER.test(line)) {
    return getPhrases({ edges, line });
  }

  return WITHOUT_EDGE_MARKS.test(line) ? [] : [{ end: line.length, start: 0 }];
}

/** `edges` is where a style, such as bold or inline code, starts or ends, sorted. */
function getSpans({ edges, text }: { edges: readonly number[]; text: string }): Span[] {
  return [...text.matchAll(LINE)].flatMap(({ 0: line, index }) =>
    getLineSpans({ edges: edges.map((edge) => edge - index), line }).map(({ end, start }) => ({
      end: end + index,
      start: start + index,
    })),
  );
}

/** `apart` is a piece styled as a quote of its own, such as bold words or inline code. */
type TextPiece = { apart: boolean; text: string };

/**
 * Keeps a Hebrew, Arabic, Persian, Urdu or Pashto phrase's own marks on the side it reads them on:
 * "מה שלומך?" ends on its left, alone or quoted inside a sentence in another language. The pieces
 * are one text's, since a phrase can start in one and end in the next.
 */
export function isolateRightToLeftPieces(pieces: readonly TextPiece[]): string[] {
  const placed = pieces.map((piece, index) => ({
    ...piece,
    start: pieces.slice(0, index).reduce((length, { text }) => length + text.length, 0),
  }));

  const spans = getSpans({
    edges: placed.flatMap(({ apart, start, text }) => (apart ? [start, start + text.length] : [])),
    text: pieces.map(({ text }) => text).join(""),
  });

  return placed.map(({ start: pieceStart, text }) => {
    const pieceEnd = pieceStart + text.length;

    return spans
      .flatMap(({ end, start }) => [
        ...(start >= pieceStart && start < pieceEnd ? [{ at: start, mark: ISOLATE }] : []),
        ...(end > pieceStart && end <= pieceEnd ? [{ at: end, mark: END_ISOLATE }] : []),
      ])
      .reduceRight((drawn, { at, mark }) => {
        const index = at - pieceStart;
        return `${drawn.slice(0, index)}${mark}${drawn.slice(index)}`;
      }, text);
  });
}

export function isolateRightToLeft(text: string): string {
  return isolateRightToLeftPieces([{ apart: false, text }]).join("");
}
