import { normalizeText } from "./passage-check";

/** The quote's pieces in its order: an ellipsis stands for the words it left out. */
function holdsInOrder({ pieces, text }: { pieces: string[]; text: string }): boolean {
  let from = 0;

  return pieces.every((piece) => {
    const at = text.indexOf(piece, from);
    from = at + piece.length;
    return at !== -1;
  });
}

/**
 * The page's own whole lines around each place it holds the passage, so a quote cropped from a line,
 * cut with an ellipsis or with a line break where the page has a space is judged by the line it
 * came from.
 */
export function findPassageLines({ passage, text }: { passage: string; text: string }): string[] {
  const pieces = normalizeText(passage)
    .split("...")
    .map((piece) => piece.trim())
    .filter(Boolean);

  const lines = text.split("\n");

  const holds = (start: number, end: number) =>
    holdsInOrder({ pieces, text: normalizeText(lines.slice(start, end + 1).join("\n")) });

  return lines.flatMap((line, start) => {
    const limit = normalizeText(line).length + pieces.join(" ").length;

    for (let end = start; end < lines.length; end += 1) {
      if (holds(start, end)) {
        return end > start && holds(start + 1, end) ? [] : [lines.slice(start, end + 1).join("\n")];
      }

      if (normalizeText(lines.slice(start, end + 1).join("\n")).length > limit) {
        return [];
      }
    }

    return [];
  });
}
