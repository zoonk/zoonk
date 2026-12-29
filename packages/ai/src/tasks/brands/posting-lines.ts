/** Longer than this, a line can say several things. */
const LONG_LINE = 80;

const BULLETS = /\s*[•●▪◦‣⁃■►➤✓✔]\s*/u;
const LEADING_MARK = /^(?:[-–—*·・]\s*|\d{1,2}[.)](?!\d)\s*)/u;

/** A piece of a posting the model names by its number, and the line of the page it's part of. */
export type PostingPiece = { end: number; line: string; lineId: number; start: number };

function splitSentences(line: string): { end: number; start: number }[] {
  const sentences = [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(line)];

  return sentences.map(({ index, segment }) => ({
    end: index + segment.trimEnd().length,
    start: index,
  }));
}

/** The posting's own words, one bullet or sentence each, in its order. */
export function listPostingPieces(page: string): PostingPiece[] {
  const lines = page
    .split("\n")
    .flatMap((line) => line.split(BULLETS))
    .map((line) => line.trim().replace(LEADING_MARK, ""))
    .filter((line) => /[\p{L}\p{N}]/u.test(line));

  return lines.flatMap((line, lineId) =>
    (line.length > LONG_LINE ? splitSentences(line) : [{ end: line.length, start: 0 }]).map(
      (range) => ({ ...range, line, lineId }),
    ),
  );
}

export function toNumberedPage(pieces: readonly PostingPiece[]): string {
  return pieces
    .map(({ end, line, start }, index) => `${index + 1}. ${line.slice(start, end)}`)
    .join("\n");
}

/**
 * The words under those numbers, exactly as the posting has them. Sentences that follow each other in
 * one paragraph stay one. A number the page doesn't have says nothing.
 */
export function readPieces({
  numbers,
  pieces,
}: {
  numbers: readonly number[];
  pieces: readonly PostingPiece[];
}): string[] {
  const picked = [...new Set(numbers)]
    .toSorted((one, other) => one - other)
    .flatMap((number) => {
      const piece = pieces[number - 1];
      return piece ? [{ number, piece }] : [];
    });

  const starts = picked.filter(({ number, piece }, index) => {
    const before = picked[index - 1];
    return !before || before.number !== number - 1 || before.piece.lineId !== piece.lineId;
  });

  return starts.map(({ number, piece }, index) => {
    const next = starts[index + 1]?.number ?? Number.POSITIVE_INFINITY;
    const last = picked.findLast((entry) => entry.number >= number && entry.number < next);
    return piece.line.slice(piece.start, last?.piece.end);
  });
}
