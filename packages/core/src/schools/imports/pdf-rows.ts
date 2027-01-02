import { type OfficeContentNode } from "officeparser";

type Piece = { left: number; middle: number; right: number; size: number; text: string };

/** Pieces nearer than this part of their height are words of one cell. */
const WORD_GAP = 0.6;
const FEWEST_COLUMNS = 2;

function listPieces(nodes: readonly OfficeContentNode[]): Piece[] {
  return nodes.flatMap((node) => {
    if (node.type !== "text") {
      return listPieces(node.children ?? []);
    }

    const { bounds, text } = node;

    return bounds && text?.trim()
      ? [
          {
            left: bounds.x,
            middle: bounds.y + bounds.height / 2,
            right: bounds.x + bounds.width,
            size: bounds.height,
            text: text.trim(),
          },
        ]
      : [];
  });
}

function toLines(pieces: Piece[]): Piece[][] {
  const lines: Piece[][] = [];

  for (const piece of pieces.toSorted((first, second) => first.middle - second.middle)) {
    const line = lines.at(-1);
    const [start] = line ?? [];

    if (line && start && Math.abs(start.middle - piece.middle) < piece.size / 2) {
      line.push(piece);
    } else {
      lines.push([piece]);
    }
  }

  return lines.map((line) => line.toSorted((first, second) => first.left - second.left));
}

function joinWords(line: Piece[]): Piece[] {
  const cells: Piece[] = [];

  for (const piece of line) {
    const last = cells.at(-1);

    if (last && piece.left - last.right < piece.size * WORD_GAP) {
      cells.splice(-1, 1, { ...last, right: piece.right, text: `${last.text} ${piece.text}` });
    } else {
      cells.push(piece);
    }
  }

  return cells;
}

function findColumns(lines: Piece[][]): { left: number; right: number }[] {
  const columns: { left: number; right: number }[] = [];

  const cells = lines
    .filter((line) => line.length >= FEWEST_COLUMNS)
    .flat()
    .toSorted((first, second) => first.left - second.left);

  for (const { left, right } of cells) {
    const last = columns.at(-1);

    if (last && left < last.right) {
      last.right = Math.max(last.right, right);
    } else {
      columns.push({ left, right });
    }
  }

  return columns;
}

/** A page whose list has no lines drawn: its columns are where nothing is ever printed. */
export function readPdfRows(nodes: readonly OfficeContentNode[]): string[][] {
  const lines = toLines(listPieces(nodes)).map((line) => joinWords(line));
  const columns = findColumns(lines);

  return lines.map((line) =>
    line.length < FEWEST_COLUMNS || columns.length === 0
      ? line.map(({ text }) => text)
      : columns.map(({ left, right }) =>
          line
            .filter((cell) => cell.left < right && cell.right > left)
            .map(({ text }) => text)
            .join(" "),
        ),
  );
}
