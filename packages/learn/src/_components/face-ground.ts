const HASH = 31;
const HASH_SIZE = 4_294_967_296;

const FIRST_HUE = 20;
const HUES = 8;
const FULL_TURN = 360;

/** One of eight soft grounds behind a person's initials, always the same for the same person. */
export function getFaceGround(id: number | string): string {
  const hash = new TextEncoder()
    .encode(String(id))
    .reduce((total, byte) => (total * HASH + byte) % HASH_SIZE, 0);

  const hue = FIRST_HUE + (hash % HUES) * (FULL_TURN / HUES);
  return `light-dark(oklch(0.92 0.028 ${hue}), oklch(0.36 0.034 ${hue}))`;
}
