/**
 * The Trickster's acts for all three apps: `pnpm characters` writes the Apple and Android tables
 * from this file, so it imports nothing and the script reads it as it is. `TricksterActor` checks it
 * against `Act`.
 */

const BLINK_KEYS = [
  { at: 2, ease: "accelerate", scale: [1, 0.1] },
  { at: 3, scale: [1, 0.1] },
] as const;

const CHUCKLE_LEFT_ARM = [
  { at: 6, ease: "swing", rotate: 13 },
  { at: 9, ease: "swing", rotate: -4 },
  { at: 12, ease: "swing", rotate: 10 },
] as const;

/** A wrong answer bounces off: the shield pushes out and comes back. */
const SHIELD_BLOCK = [
  { at: 2, ease: "out", scale: 1.1 },
  { at: 6, ease: "spring", scale: 1 },
] as const;

const SMUG_FACE = [
  {
    keys: [
      { at: 3, ease: "accelerate", scale: [1, 0.7] },
      { at: 4, scale: [1, 0.7] },
    ],
    part: "eye-left",
    settle: "out",
  },
  {
    keys: [
      { at: 3, ease: "accelerate", scale: [1, 0.7] },
      { at: 4, scale: [1, 0.7] },
    ],
    part: "eye-right",
    settle: "out",
  },
  {
    keys: [{ at: 7, ease: "out", rotate: -9, translate: [0, -4.5] }],
    part: "brow-right",
    settle: "spring",
  },
  { keys: [{ at: 7, ease: "out", translate: [0, 1] }], part: "brow-left", settle: "spring" },
  {
    keys: [
      { at: 4, ease: "hold", scale: [0.9, 0.9] },
      { at: 8, ease: "out", scale: [1.08, 1.05] },
    ],
    part: "mouth",
    settle: "spring",
  },
] as const;

const BLINK = {
  frames: 6,
  tracks: [
    { keys: BLINK_KEYS, part: "eye-left" },
    { keys: BLINK_KEYS, part: "eye-right" },
  ],
} as const;

const SLY = {
  frames: 12,
  swapAt: 2,
  to: "sly",
  tracks: [
    { keys: [...BLINK_KEYS, { at: 6, ease: "out", scale: [1, 1] }], part: "eye-left" },
    { keys: [...BLINK_KEYS, { at: 6, ease: "out", scale: [1, 1] }], part: "eye-right" },
    { keys: [], part: "crown", settle: "follow" },
    { keys: [], part: "tail", settle: "follow" },
    { keys: [{ at: 2, ease: "out", rotate: -7, scale: 0.92 }], part: "shield", settle: "spring" },
  ],
} as const;

/**
 * A right answer lands with the `crack` sound: the shield recoils as three sparks flare at the new
 * crack, his eyes find it, he winces as the arm jolts a beat later, his brows jump, the crown hops
 * and the tail curls last. He lands sly, so the face swaps from smug inside the wince.
 */
const FLINCH = {
  frames: 18,
  swapAt: 4,
  to: "sly",
  tracks: [
    {
      keys: [
        { at: 2, ease: "out", translate: [-1.8, 1.2] },
        { at: 10, translate: [-1.8, 1.2] },
      ],
      part: "pupil-left",
      settle: "out",
    },
    {
      keys: [
        { at: 2, ease: "out", translate: [-1.8, 1.2] },
        { at: 10, translate: [-1.8, 1.2] },
      ],
      part: "pupil-right",
      settle: "out",
    },
    {
      keys: [
        { at: 3, scale: [1, 1] },
        { at: 4, ease: "accelerate", scale: [1, 0.4] },
        { at: 5, scale: [1, 0.4] },
        { at: 8, ease: "out", scale: [1.08, 1.08] },
      ],
      part: "eye-left",
      settle: "out",
    },
    {
      keys: [
        { at: 3, scale: [1, 1] },
        { at: 4, ease: "accelerate", scale: [1, 0.4] },
        { at: 5, scale: [1, 0.4] },
        { at: 8, ease: "out", scale: [1.08, 1.08] },
      ],
      part: "eye-right",
      settle: "out",
    },
    {
      keys: [
        { at: 5, translate: [0, 0] },
        { at: 7, ease: "out", translate: [0, -4] },
        { at: 11, ease: "swing", translate: [0, -1] },
      ],
      part: "brow-left",
      settle: "spring",
    },
    {
      keys: [
        { at: 5, translate: [0, 0] },
        { at: 7, ease: "out", translate: [0, -4.5] },
        { at: 11, ease: "swing", translate: [0, -1] },
      ],
      part: "brow-right",
      settle: "spring",
    },
    { keys: [{ at: 4, ease: "out", scale: [0.88, 1.12] }], part: "mouth", settle: "spring" },
    {
      keys: [
        { at: 4, ease: "out", rotate: -1.5, scale: [0.97, 1.03] },
        { at: 9, ease: "swing", rotate: 0, scale: [1.01, 0.99] },
      ],
      part: "body",
      settle: "spring",
    },
    {
      keys: [
        { at: 1, rotate: 0 },
        { at: 3, ease: "out", rotate: 14 },
        { at: 8, ease: "swing", rotate: -4 },
      ],
      part: "arm-left",
      settle: "spring",
    },
    {
      keys: [
        { at: 2, ease: "out", rotate: -9, translate: [-3, 1.5] },
        { at: 7, ease: "swing", rotate: 2, translate: [0.5, 0] },
      ],
      part: "shield",
      settle: "spring",
    },
    {
      keys: [
        { at: 0, opacity: 0, scale: 0.4 },
        { at: 1, ease: "out", opacity: 1, scale: 1 },
        { at: 7, ease: "out", opacity: 1, scale: 1.35 },
        { at: 11, ease: "out", opacity: 0, scale: 1.5 },
        { at: 18, opacity: 0, scale: 1 },
      ],
      part: "shield-sparks",
      rest: { opacity: 0 },
    },
    {
      keys: [
        { at: 6, rotate: 0, translate: [0, 0] },
        { at: 8, ease: "out", rotate: -8, translate: [0, -5] },
        { at: 11, ease: "accelerate", rotate: 3, translate: [0, 0.5] },
      ],
      part: "crown",
      settle: "follow",
    },
    {
      keys: [
        { at: 8, ease: "swing", rotate: -10 },
        { at: 13, ease: "swing", rotate: 8 },
      ],
      part: "tail",
      settle: "follow",
    },
  ],
} as const;

const SMUG = {
  frames: 22,
  swapAt: 4,
  to: "smug",
  tracks: [
    ...SMUG_FACE,
    {
      keys: [
        { at: 6, ease: "swing", scale: [1.04, 0.94] },
        { at: 9, ease: "swing", scale: [0.985, 1.035] },
        { at: 12, ease: "swing", scale: [1.03, 0.955] },
        { at: 15, ease: "swing", scale: [0.995, 1.01] },
      ],
      part: "body",
      settle: "spring",
    },
    { keys: CHUCKLE_LEFT_ARM, part: "arm-left", settle: "swing" },
    { keys: [...SHIELD_BLOCK, ...CHUCKLE_LEFT_ARM], part: "shield", settle: "swing" },
    {
      keys: [
        { at: 7, ease: "swing", rotate: -11 },
        { at: 10, ease: "swing", rotate: 3 },
        { at: 13, ease: "swing", rotate: -8 },
      ],
      part: "arm-right",
      settle: "swing",
    },
    { keys: [{ at: 8, ease: "out", rotate: -17 }], part: "crown", settle: "follow" },
    {
      keys: [
        { at: 5, ease: "swing", rotate: 6 },
        { at: 10, ease: "out", rotate: -15 },
      ],
      part: "tail",
      settle: "follow",
    },
  ],
} as const;

/** The arms drop a frame apart and the crown slides last, so nothing stops at the same time. */
const DEFEAT = {
  frames: 42,
  swapAt: 10,
  to: "defeated",
  tracks: [
    {
      keys: [
        { at: 4, ease: "out", rotate: -1.5, scale: [0.95, 1.08] },
        { at: 9, rotate: -1.5, scale: [0.96, 1.065] },
        { at: 20, ease: "swing", rotate: 6, scale: [1.05, 0.91] },
        { at: 27, ease: "spring", rotate: 5, scale: [1.03, 0.95] },
        { at: 32, ease: "swing", rotate: 5, scale: [1.04, 0.935] },
        { at: 38, ease: "swing", rotate: 5, scale: [1.03, 0.95] },
      ],
      part: "body",
      settle: "swing",
    },
    {
      keys: [
        { at: 4, ease: "out", scale: 1.2 },
        { at: 8, scale: 1.15 },
        { at: 10, ease: "accelerate", scale: [1, 0.12] },
        { at: 13, scale: [1, 0.12] },
        { at: 21, ease: "swing", scale: [1, 1] },
      ],
      part: "eye-left",
      settle: "out",
    },
    {
      keys: [
        { at: 4, ease: "out", scale: 1.2 },
        { at: 8, scale: 1.15 },
        { at: 10, ease: "accelerate", scale: [1, 0.12] },
        { at: 13, scale: [1, 0.12] },
        { at: 21, ease: "swing", scale: [1, 1] },
      ],
      part: "eye-right",
      settle: "out",
    },
    {
      keys: [
        { at: 4, ease: "out", translate: [0, -4.5] },
        { at: 9, translate: [0, -4] },
        { at: 10, ease: "hold", translate: [0, -1] },
        { at: 22, ease: "swing", translate: [0, 0.5] },
      ],
      part: "brow-left",
      settle: "spring",
    },
    {
      keys: [
        { at: 4, ease: "out", translate: [0, -5] },
        { at: 9, translate: [0, -4.5] },
        { at: 10, ease: "hold", translate: [0, -1] },
        { at: 22, ease: "swing", translate: [0, 0.5] },
      ],
      part: "brow-right",
      settle: "spring",
    },
    {
      keys: [
        { at: 4, ease: "out", scale: [0.85, 1.2] },
        { at: 10, ease: "hold", scale: [0.6, 0.6] },
        { at: 19, ease: "swing", scale: [1.05, 1.1] },
      ],
      part: "mouth",
      settle: "spring",
    },
    {
      keys: [
        { at: 4, ease: "out", rotate: 14 },
        { at: 12, rotate: 10 },
        { at: 22, ease: "swing", rotate: -28 },
      ],
      part: "arm-left",
      settle: "spring",
    },
    {
      keys: [
        { at: 5, ease: "out", rotate: -14 },
        { at: 13, rotate: -10 },
        { at: 24, ease: "swing", rotate: 28 },
      ],
      part: "arm-right",
      settle: "spring",
    },
    {
      keys: [
        { at: 4, ease: "out", rotate: -10 },
        { at: 14, ease: "swing", rotate: -5 },
        { at: 26, ease: "swing", rotate: 22 },
      ],
      part: "tail",
      settle: "follow",
    },
    {
      keys: [
        { at: 4, ease: "out", rotate: -14, translate: [0, -4] },
        { at: 12, ease: "swing", rotate: -11, translate: [0, -2] },
        { at: 27, ease: "accelerate", rotate: -24, translate: [-4, 10] },
      ],
      part: "crown",
      settle: "follow",
    },
    {
      keys: [
        { at: 0, opacity: 0, translate: [0, -4] },
        { at: 28, opacity: 0, translate: [0, -4] },
        { at: 31, ease: "out", opacity: 1 },
      ],
      part: "sweat",
      settle: "swing",
    },
    {
      keys: [
        { at: 2, ease: "out", scale: 1.14 },
        { at: 5, ease: "out", scale: 1 },
      ],
      part: "shield",
    },
    {
      keys: [
        { at: 1, opacity: 0 },
        { at: 2, ease: "hold", opacity: 1 },
      ],
      part: "shield-fracture",
    },
    {
      keys: [
        { at: 4, rotate: 0, translate: [0, 0] },
        { at: 9, ease: "out", rotate: -14, translate: [-6, -7] },
        { at: 17, ease: "accelerate", rotate: -74, translate: [5, 22] },
        { at: 20, ease: "out", rotate: -66, translate: [5, 19] },
        { at: 23, ease: "accelerate", rotate: -70, translate: [5, 21] },
      ],
      part: "shield-left",
      settle: "spring",
    },
    {
      keys: [
        { at: 4, rotate: 0, translate: [0, 0] },
        { at: 10, ease: "out", rotate: 18, translate: [10, -6] },
        { at: 19, ease: "accelerate", rotate: 86, translate: [16, 25] },
        { at: 22, ease: "out", rotate: 78, translate: [16, 22] },
        { at: 25, ease: "accelerate", rotate: 82, translate: [16, 24] },
      ],
      part: "shield-right",
      settle: "spring",
    },
  ],
} as const;

/** The duel is his: the shield comes up whole, a glint runs across it, and he chuckles behind it. */
const TRIUMPH = {
  frames: 30,
  swapAt: 4,
  to: "smug",
  tracks: [
    ...SMUG_FACE,
    {
      keys: [
        { at: 8, ease: "swing", scale: [1.04, 0.94] },
        { at: 12, ease: "swing", scale: [0.985, 1.035] },
        { at: 16, ease: "swing", scale: [1.03, 0.955] },
        { at: 20, ease: "swing", scale: [0.995, 1.01] },
      ],
      part: "body",
      settle: "spring",
    },
    {
      keys: [
        ...SHIELD_BLOCK,
        { at: 6, rotate: 0, translate: [0, 0] },
        { at: 12, ease: "out", rotate: -6, translate: [2, -9] },
        { at: 22, rotate: -6, translate: [2, -9] },
      ],
      part: "shield",
      settle: "swing",
    },
    {
      keys: [
        { at: 0, opacity: 0, translate: [-26, 0] },
        { at: 11, opacity: 0, translate: [-26, 0] },
        { at: 13, ease: "out", opacity: 0.7 },
        { at: 19, ease: "swing", opacity: 0.7, translate: [30, 0] },
        { at: 21, ease: "out", opacity: 0, translate: [34, 0] },
        { at: 30, opacity: 0, translate: [34, 0] },
      ],
      part: "shield-glint",
      rest: { opacity: 0 },
    },
    {
      keys: [
        { at: 9, ease: "swing", rotate: -11 },
        { at: 13, ease: "swing", rotate: 3 },
        { at: 17, ease: "swing", rotate: -8 },
      ],
      part: "arm-right",
      settle: "swing",
    },
    { keys: [{ at: 10, ease: "out", rotate: -17 }], part: "crown", settle: "follow" },
    {
      keys: [
        { at: 6, ease: "swing", rotate: 6 },
        { at: 12, ease: "out", rotate: -15 },
      ],
      part: "tail",
      settle: "follow",
    },
  ],
} as const;

export const TRICKSTER_ACTS = {
  blink: BLINK,
  defeat: DEFEAT,
  flinch: FLINCH,
  sly: SLY,
  smug: SMUG,
  triumph: TRIUMPH,
} as const;

export type TricksterActName = keyof typeof TRICKSTER_ACTS;
