const HASH = 31;
const HASH_SIZE = 2 ** 32;

/** The eight soft grounds behind initials, as hues; `[data-face]` in `globals.css` has their strength. */
export const FACE_HUES = [20, 65, 110, 155, 200, 245, 290, 335] as const;

/** Always the same one for the same person. */
export function getFaceHue(id: number | string): number {
  const hash = [...String(id)].reduce(
    (total, letter) => (total * HASH + (letter.codePointAt(0) ?? 0)) % HASH_SIZE,
    0,
  );

  return FACE_HUES[hash % FACE_HUES.length] ?? FACE_HUES[0];
}
