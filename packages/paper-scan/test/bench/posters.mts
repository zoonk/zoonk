import { join } from "node:path";
import sharp from "sharp";
import { type Random, seededRandom } from "./random.mts";

const SIZE = 600;

/** Things on a school's walls, floor and shirts that look a little like a card. */
export async function makePosters(folder: string) {
  const random = seededRandom(99);

  const pictures: Record<string, string> = {
    "checker.png": grid({ cells: 8, isDark: (column, row) => (column + row) % 2 === 0 }),
    "plaid.png": stripes("#b33", "#224", 10) + stripes("#0006", "#fff3", 6, true),
    "poster-chess.png": grid({ cells: 8, isDark: (column, row) => (column + row) % 2 === 1 }),
    "poster-crossword.png": grid({ cells: 11, isDark: () => random.chance(0.4) }),
    "poster-frame.png": framed(`<circle cx="300" cy="300" r="120" fill="#c33"/>`),
    "poster-qr.png": grid({ cells: 21, isDark: () => random.chance(0.5) }),
    "poster-squares-a.png": framed(blocks(random)),
    "poster-squares-b.png": framed(blocks(random)),
    "poster-table.png": lines(12),
    "poster-text.png": text(),
    "poster-window.png": framed(
      `<path d="M300 90V510M90 300H510" stroke="#111" stroke-width="60"/>`,
    ),
    "stripes.png": stripes("#123", "#eee", 12),
    "tiles.png": grid({ cells: 6, isDark: () => random.chance(0.25) }),
    "wood.png": stripes("#8a5a33", "#7a4c28", 20),
  };

  await Promise.all(
    Object.entries(pictures).map(([name, inside]) =>
      sharp(
        Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect width="600" height="600" fill="#f2efe6"/>${inside}</svg>`,
        ),
      )
        .png()
        .toFile(join(folder, name)),
    ),
  );

  return Object.keys(pictures).filter((name) => name.startsWith("poster"));
}

function grid({
  cells,
  isDark,
}: {
  cells: number;
  isDark: (column: number, row: number) => boolean;
}) {
  const cell = SIZE / cells;

  return Array.from({ length: cells * cells }, (_, at) => at)
    .filter((at) => isDark(at % cells, Math.floor(at / cells)))
    .map(
      (at) =>
        `<rect x="${(at % cells) * cell}" y="${Math.floor(at / cells) * cell}" width="${cell + 0.5}" height="${cell + 0.5}" fill="#161616"/>`,
    )
    .join("");
}

/** A black frame with squares inside: the closest thing to a card that isn't one. */
function framed(inside: string) {
  return `<path d="M50 50H550V550H50zM130 130V470H470V130z" fill="#141414"/>${inside}`;
}

function blocks(random: Random) {
  return Array.from({ length: 16 }, (_, at) => at)
    .filter(() => random.chance(0.5))
    .map(
      (at) =>
        `<rect x="${130 + (at % 4) * 85}" y="${130 + Math.floor(at / 4) * 85}" width="85.5" height="85.5" fill="#141414"/>`,
    )
    .join("");
}

function stripes(one: string, other: string, count: number, across = false) {
  const width = SIZE / count;

  return Array.from({ length: count }, (_, i) =>
    across
      ? `<rect y="${i * width}" width="600" height="${width}" fill="${i % 2 ? one : other}"/>`
      : `<rect x="${i * width}" width="${width}" height="600" fill="${i % 2 ? one : other}"/>`,
  ).join("");
}

function lines(count: number) {
  return Array.from(
    { length: count },
    (_, i) =>
      `<path d="M30 ${40 + i * 45}H570M${40 + i * 45} 30V570" stroke="#222" stroke-width="5"/>`,
  ).join("");
}

function text() {
  return Array.from(
    { length: 11 },
    (_, i) =>
      `<text x="40" y="${70 + i * 48}" font-family="Helvetica" font-size="40" font-weight="700">${["LEER ES VOLAR", "2 × 7 = 14", "Aa Bb Cc Dd Ee", "Silence, please"][i % 4]}</text>`,
  ).join("");
}
