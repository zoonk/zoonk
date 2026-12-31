const HASH = 31;
const HASH_SIZE = 4_294_967_296;

const FIRST_HUE = 20;
const HUES = 8;
const FULL_TURN = 360;

/**
 * One of eight soft grounds behind a person's initials, always the same for the same person.
 * `[data-face]` in `globals.css` has their strength.
 */
export function getFaceHue(id: number | string): number {
  const hash = new TextEncoder()
    .encode(String(id))
    .reduce((total, byte) => (total * HASH + byte) % HASH_SIZE, 0);

  return FIRST_HUE + (hash % HUES) * (FULL_TURN / HUES);
}
