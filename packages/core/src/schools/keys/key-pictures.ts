/** The pictures a child picks from, in the order they're drawn. Adding one changes nobody's. */
export const KEY_PICTURES = [
  "sun",
  "fish",
  "house",
  "apple",
  "boat",
  "star",
  "tree",
  "cat",
  "ball",
  "moon",
  "flower",
  "umbrella",
] as const;

export type KeyPicture = (typeof KEY_PICTURES)[number];

/** How many of them a child taps, in order: over twenty thousand ways, and still a line a child can say. */
export const PICTURES_TO_TAP = 4;
