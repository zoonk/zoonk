/** A mark is a black square frame, one cell thick, around 4 by 4 cells that say its number. */
export const INNER_CELLS = 4;
export const MARK_CELLS = 6;

/**
 * 60 patterns of 16 cells. Turned any way, each differs from every other, and from itself turned, in
 * at least 6 cells (a Nordstrom-Robinson code, without the patterns that look the same upside down).
 * Seen from behind, through thin paper, each still differs in 2. The first cell is the highest bit,
 * read left to right and top to bottom. Schools keep printed cards for years, so never change it.
 */
export const CARD_PATTERNS = [
  489, 603, 924, 1127, 1490, 1713, 1834, 2292, 2355, 2735, 2886, 3102, 3461, 3965, 4157, 4518, 4805,
  5259, 5452, 5886, 6250, 6623, 6802, 6921, 7249, 7716, 8163, 9091, 9663, 10_393, 10_540, 11_258,
  11_595, 11_991, 12_531, 12_570, 13_167, 14_297, 15_285, 15_597, 15_931, 16_270, 16_655, 17_399,
  20_379, 21_883, 22_445, 23_289, 23_358, 23_735, 24_143, 25_401, 26_462, 28_745, 29_343, 31_147,
  32_029, 37_819, 40_239, 40_605,
];

/** A sheet's corners: top left, top right, bottom right, bottom left. 4 cells from any card. */
export const CORNER_PATTERNS = [6345, 6997, 17_043, 23_969];

export function isBlack(pattern: number, column: number, row: number) {
  return ((pattern >> (INNER_CELLS * INNER_CELLS - 1 - (row * INNER_CELLS + column))) & 1) === 1;
}
