/**
 * The buddy's acts for all three apps: `pnpm characters` writes the Apple and Android tables from
 * this file, so it imports nothing and the script reads it as it is. `BuddyActor` checks it against
 * `Act`. Each kind moves its own loose parts: Zu's two antennae, Beep's one, Noodle's folds and
 * Otto's three lower tentacles; a track for a part a kind doesn't have moves nothing on it.
 */

const LID_REST = { opacity: 0 } as const;

/** Lids close fast and open slower, as people blink (Trutoiu et al., "Modeling and Animating Eye Blinks", 2011). */
function blinkEyes(from: number) {
  return [
    { at: from, scale: [1, 1] },
    { at: from + 2, ease: "accelerate", scale: [1, 0.1] },
    { at: from + 3, scale: [1, 0.1] },
    { at: from + 6, ease: "out", scale: [1, 1] },
  ] as const;
}

function blinkLids(from: number) {
  return [
    { at: from + 1.6, ease: "hold", opacity: 1 },
    { at: from + 3.4, ease: "hold", opacity: 0 },
  ] as const;
}

type Keys = readonly { at: number }[];

function both<const Track extends Keys, const Settle extends string | undefined = undefined>(
  part: "eye" | "lid" | "pupil",
  keys: Track,
  settle?: Settle,
) {
  const rest = part === "lid" ? LID_REST : undefined;

  return [
    { keys, part: `${part}-left`, rest, settle },
    { keys, part: `${part}-right`, rest, settle },
  ] as const;
}

const BLINK = {
  frames: 6,
  tracks: [...both("eye", blinkEyes(0)), ...both("lid", blinkLids(0))],
} as const;

const GLANCE = {
  frames: 26,
  tracks: [
    ...both("pupil", [
      { at: 2, ease: "out", translate: [2.6, -0.4] },
      { at: 14, translate: [2.6, -0.4] },
      { at: 16, ease: "out", translate: [0, 0] },
    ]),
    ...both("eye", blinkEyes(15)),
    ...both("lid", blinkLids(15)),
    {
      keys: [
        { at: 1, translate: [0, 0] },
        { at: 8, ease: "swing", translate: [1.4, 0] },
        { at: 15, translate: [1.4, 0] },
      ],
      part: "face",
      settle: "swing",
    },
    {
      keys: [
        { at: 1, rotate: 0 },
        { at: 8, ease: "swing", rotate: 3 },
        { at: 15, rotate: 3 },
        { at: 22, ease: "swing", rotate: 0 },
      ],
      part: "head",
    },
    {
      keys: [
        { at: 3, rotate: 0 },
        { at: 8, ease: "swing", rotate: -4 },
        { at: 14, ease: "follow", rotate: 0 },
        { at: 19, ease: "swing", rotate: 3 },
      ],
      part: "antenna-left",
      settle: "follow",
    },
    {
      keys: [
        { at: 4, rotate: 0 },
        { at: 9, ease: "swing", rotate: -3.5 },
        { at: 15, ease: "follow", rotate: 0 },
        { at: 20, ease: "swing", rotate: 2.5 },
      ],
      part: "antenna-right",
      settle: "follow",
    },
    {
      keys: [
        { at: 3, rotate: 0 },
        { at: 8, ease: "swing", rotate: -4 },
        { at: 14, ease: "follow", rotate: 0 },
        { at: 19, ease: "swing", rotate: 3 },
      ],
      part: "antenna",
      settle: "follow",
    },
    {
      keys: [
        { at: 3, translate: [0, 0] },
        { at: 9, ease: "swing", translate: [-1.6, 0.4] },
        { at: 15, ease: "follow", translate: [0.6, 0] },
        { at: 21, ease: "swing", translate: [-0.4, 0] },
      ],
      part: "folds",
      settle: "follow",
    },
    {
      keys: [
        { at: 3, rotate: 0 },
        { at: 9, ease: "swing", rotate: 6 },
        { at: 15, ease: "follow", rotate: -2 },
      ],
      part: "tentacle-left",
      settle: "follow",
    },
    {
      keys: [
        { at: 4, rotate: 0 },
        { at: 10, ease: "swing", rotate: 5 },
        { at: 16, ease: "follow", rotate: -1.5 },
      ],
      part: "tentacle-middle",
      settle: "follow",
    },
    {
      keys: [
        { at: 5, rotate: 0 },
        { at: 11, ease: "swing", rotate: 4 },
        { at: 17, ease: "follow", rotate: -1 },
      ],
      part: "tentacle-right",
      settle: "follow",
    },
  ],
} as const;

const SMILE = {
  frames: 16,
  swapAt: 4,
  to: "happy",
  tracks: [
    ...both(
      "eye",
      [
        { at: 3, ease: "swing", scale: [1, 0.86] },
        { at: 7, scale: [1, 0.9] },
      ],
      "spring",
    ),
    {
      keys: [
        { at: 3, ease: "accelerate", scale: [1.12, 0.7] },
        { at: 4, ease: "hold", scale: [0.82, 1.2] },
        { at: 8, ease: "out", scale: [1.06, 0.96] },
      ],
      part: "mouth",
      settle: "spring",
    },
    {
      keys: [
        { at: 2, rotate: 0 },
        { at: 7, ease: "swing", rotate: -2.5 },
        { at: 11, rotate: -2.5 },
      ],
      part: "head",
      settle: "swing",
    },
    { keys: [{ at: 6, ease: "out", scale: [0.98, 1.025] }], part: "body", settle: "spring" },
    { keys: [{ at: 7, ease: "out", rotate: -3 }], part: "antenna-left", settle: "follow" },
    { keys: [{ at: 8, ease: "out", rotate: 2.5 }], part: "antenna-right", settle: "follow" },
    { keys: [{ at: 7, ease: "out", rotate: -3 }], part: "antenna", settle: "follow" },
    { keys: [{ at: 8, ease: "out", translate: [0.8, -1.4] }], part: "folds", settle: "follow" },
    { keys: [{ at: 7, ease: "out", rotate: -4 }], part: "tentacle-left", settle: "follow" },
    { keys: [{ at: 8, ease: "out", rotate: 2 }], part: "tentacle-middle", settle: "follow" },
    { keys: [{ at: 9, ease: "out", rotate: 3.5 }], part: "tentacle-right", settle: "follow" },
  ],
} as const;

/** The arms swing one a frame behind the other and not as far, so they never mirror. */
const CHEER = {
  frames: 30,
  swapAt: 4,
  to: "cheer",
  tracks: [
    {
      keys: [
        { at: 4, ease: "accelerate", scale: [1.06, 0.88] },
        { at: 8, ease: "out", scale: [0.95, 1.08] },
        { at: 12, ease: "swing", scale: [1.03, 0.97] },
        { at: 16, ease: "swing", scale: [0.99, 1.01] },
      ],
      part: "body",
      settle: "spring",
    },
    {
      keys: [
        { at: 4, ease: "accelerate", scale: [1.08, 1] },
        { at: 8, ease: "out", scale: [0.94, 1] },
      ],
      part: "shadow",
      settle: "spring",
    },
    ...both(
      "eye",
      [
        { at: 3, ease: "accelerate", scale: [1, 0.15] },
        { at: 5, scale: [1, 0.15] },
        { at: 8, ease: "out", scale: [1.06, 1.14] },
      ],
      "spring",
    ),
    {
      keys: [
        { at: 3, ease: "accelerate", scale: [0.8, 0.6] },
        { at: 4, ease: "hold", scale: [0.5, 0.3] },
        { at: 8, ease: "out", scale: [1.12, 1.18] },
      ],
      part: "mouth",
      settle: "spring",
    },
    {
      keys: [
        { at: 4, ease: "accelerate", rotate: -12 },
        { at: 9, ease: "out", rotate: 96 },
        { at: 13, ease: "swing", rotate: 80 },
        { at: 17, ease: "swing", rotate: 90 },
        { at: 20, rotate: 88 },
      ],
      part: "arm-left",
      settle: "swing",
    },
    {
      keys: [
        { at: 5, ease: "accelerate", rotate: 12 },
        { at: 10, ease: "out", rotate: -88 },
        { at: 14, ease: "swing", rotate: -74 },
        { at: 18, ease: "swing", rotate: -84 },
        { at: 21, rotate: -82 },
      ],
      part: "arm-right",
      settle: "swing",
    },
    {
      keys: [
        { at: 5, ease: "accelerate", rotate: 0 },
        { at: 10, ease: "out", rotate: -3 },
        { at: 18, ease: "swing", rotate: 2 },
      ],
      part: "head",
      settle: "swing",
    },
    {
      keys: [
        { at: 4, ease: "swing", rotate: 6 },
        { at: 9, ease: "out", rotate: -16 },
      ],
      part: "antenna-left",
      settle: "follow",
    },
    {
      keys: [
        { at: 5, ease: "swing", rotate: -6 },
        { at: 10, ease: "out", rotate: 15 },
      ],
      part: "antenna-right",
      settle: "follow",
    },
    {
      keys: [
        { at: 4, ease: "swing", rotate: 5 },
        { at: 9, ease: "out", rotate: -14 },
      ],
      part: "antenna",
      settle: "follow",
    },
    {
      keys: [
        { at: 4, ease: "accelerate", translate: [0, 2] },
        { at: 9, ease: "out", translate: [0, -3] },
        { at: 14, ease: "swing", translate: [0, 1] },
      ],
      part: "folds",
      settle: "follow",
    },
    {
      keys: [
        { at: 4, ease: "accelerate", rotate: 12 },
        { at: 9, ease: "out", rotate: -9 },
        { at: 14, ease: "swing", rotate: 5 },
      ],
      part: "tentacle-left",
      settle: "follow",
    },
    {
      keys: [
        { at: 5, ease: "accelerate", rotate: -5 },
        { at: 10, ease: "out", rotate: 6 },
        { at: 15, ease: "swing", rotate: -3 },
      ],
      part: "tentacle-middle",
      settle: "follow",
    },
    {
      keys: [
        { at: 5, ease: "accelerate", rotate: -10 },
        { at: 11, ease: "out", rotate: 8 },
        { at: 16, ease: "swing", rotate: -4 },
      ],
      part: "tentacle-right",
      settle: "follow",
    },
  ],
} as const;

const SURPRISE = {
  frames: 22,
  swapAt: 3,
  to: "wow",
  tracks: [
    {
      keys: [
        { at: 2, ease: "accelerate", scale: [1.03, 0.95] },
        { at: 5, ease: "out", scale: [0.97, 1.06] },
      ],
      part: "body",
      settle: "spring",
    },
    ...both("eye", [
      { at: 2, ease: "accelerate", scale: [1, 0.8] },
      { at: 3, ease: "hold", scale: [0.9, 0.85] },
      { at: 6, ease: "out", scale: 1.12 },
      { at: 11, ease: "spring", scale: 1 },
      { at: 13, scale: [1, 1] },
      { at: 15, ease: "accelerate", scale: [1, 0.1] },
      { at: 16, scale: [1, 0.1] },
      { at: 19, ease: "out", scale: [1, 1] },
    ]),
    ...both("lid", blinkLids(13)),
    {
      keys: [
        { at: 3, ease: "hold", scale: 0.4 },
        { at: 6, ease: "out", scale: 1.15 },
      ],
      part: "mouth",
      settle: "spring",
    },
    { keys: [{ at: 5, ease: "out", rotate: -2.5 }], part: "head", settle: "swing" },
    { keys: [{ at: 5, ease: "out", rotate: 22 }], part: "arm-left", settle: "swing" },
    { keys: [{ at: 6, ease: "out", rotate: -20 }], part: "arm-right", settle: "swing" },
    { keys: [{ at: 5, ease: "out", rotate: -14 }], part: "antenna-left", settle: "follow" },
    { keys: [{ at: 6, ease: "out", rotate: 13 }], part: "antenna-right", settle: "follow" },
    { keys: [{ at: 5, ease: "out", rotate: -12 }], part: "antenna", settle: "follow" },
    { keys: [{ at: 6, ease: "out", translate: [0, -2.6] }], part: "folds", settle: "follow" },
    { keys: [{ at: 5, ease: "out", rotate: 9 }], part: "tentacle-left", settle: "follow" },
    { keys: [{ at: 6, ease: "out", rotate: -2 }], part: "tentacle-middle", settle: "follow" },
    { keys: [{ at: 6, ease: "out", rotate: -8 }], part: "tentacle-right", settle: "follow" },
  ],
} as const;

const PROUD = {
  frames: 24,
  swapAt: 5,
  to: "proud",
  tracks: [
    ...both("eye", [
      { at: 4, ease: "accelerate", scale: [1, 0.15] },
      { at: 6, scale: [1, 0.15] },
      { at: 10, ease: "out", scale: [1, 1] },
    ]),
    {
      keys: [
        { at: 2, rotate: 0 },
        { at: 10, ease: "swing", rotate: -4 },
        { at: 17, rotate: -4 },
      ],
      part: "head",
      settle: "swing",
    },
    {
      keys: [
        { at: 3, translate: [0, 0] },
        { at: 10, ease: "swing", translate: [0, -1.5] },
        { at: 17, translate: [0, -1.5] },
      ],
      part: "face",
      settle: "swing",
    },
    { keys: [{ at: 9, ease: "out", scale: [0.98, 1.04] }], part: "body", settle: "spring" },
    {
      keys: [
        { at: 5, ease: "hold", translate: [0, 2.5] },
        { at: 11, ease: "out", translate: [0, -1.5] },
      ],
      part: "brow-left",
      settle: "spring",
    },
    {
      keys: [
        { at: 5, ease: "hold", translate: [0, 2.5] },
        { at: 12, ease: "out", translate: [0, -1.5] },
      ],
      part: "brow-right",
      settle: "spring",
    },
    {
      keys: [
        { at: 5, ease: "hold", scale: [0.8, 0.8] },
        { at: 10, ease: "out", scale: [1.06, 1] },
      ],
      part: "mouth",
      settle: "spring",
    },
    { keys: [{ at: 10, ease: "swing", rotate: 5 }], part: "antenna-left", settle: "follow" },
    { keys: [{ at: 11, ease: "swing", rotate: 4 }], part: "antenna-right", settle: "follow" },
    { keys: [{ at: 10, ease: "swing", rotate: 4 }], part: "antenna", settle: "follow" },
    {
      keys: [
        { at: 6, ease: "hold", translate: [0, 1] },
        { at: 12, ease: "swing", translate: [-0.6, -1.8] },
      ],
      part: "folds",
      settle: "follow",
    },
    { keys: [{ at: 9, ease: "swing", rotate: -10 }], part: "arm-left", settle: "swing" },
    { keys: [{ at: 10, ease: "swing", rotate: 9 }], part: "arm-right", settle: "swing" },
    { keys: [{ at: 11, ease: "swing", rotate: 5 }], part: "tentacle-left", settle: "follow" },
    { keys: [{ at: 12, ease: "swing", rotate: -2 }], part: "tentacle-middle", settle: "follow" },
    { keys: [{ at: 12, ease: "swing", rotate: -4 }], part: "tentacle-right", settle: "follow" },
  ],
} as const;

/**
 * One place on along a road, which moves under it while it's off the ground (`--animate-travel`,
 * frames 5 to 15): the shadow stays down and thins, the feet leave last, and the loose parts drag.
 */
const HOP = {
  frames: 32,
  tracks: [
    ...both("pupil", [
      { at: 2, ease: "out", translate: [2.6, 0.4] },
      { at: 14, translate: [2.6, 0.4] },
      { at: 18, ease: "out", translate: [0, 0] },
    ]),
    ...both("eye", blinkEyes(16)),
    ...both("lid", blinkLids(16)),
    {
      keys: [
        { at: 4, ease: "swing", scale: [1.09, 0.85] },
        { at: 5, translate: [0, 0] },
        { at: 6, ease: "accelerate", scale: [0.94, 1.1] },
        { at: 10, ease: "out", scale: [1, 1], translate: [0, -34] },
        { at: 14, ease: "accelerate", scale: [0.95, 1.07] },
        { at: 15, ease: "accelerate", translate: [0, 0] },
        { at: 17, ease: "out", scale: [1.1, 0.86] },
        { at: 21, ease: "swing", scale: [0.98, 1.03] },
      ],
      part: "body",
      settle: "spring",
    },
    {
      keys: [
        { at: 5.5, translate: [0, 0] },
        { at: 10, ease: "out", translate: [0, -31] },
        { at: 15, ease: "accelerate", translate: [0, 0] },
      ],
      part: "feet",
    },
    {
      keys: [
        { at: 4, ease: "swing", scale: [1.08, 1] },
        { at: 10, ease: "out", scale: [0.62, 0.8] },
        { at: 15, ease: "accelerate", scale: [1.06, 1] },
        { at: 17, ease: "out", scale: [1.12, 1] },
      ],
      part: "shadow",
      settle: "spring",
    },
    {
      keys: [
        { at: 4, ease: "swing", rotate: -10 },
        { at: 9, ease: "out", rotate: 62 },
        { at: 15, ease: "swing", rotate: 40 },
        { at: 19, ease: "out", rotate: -8 },
      ],
      part: "arm-left",
      settle: "swing",
    },
    {
      keys: [
        { at: 5, ease: "swing", rotate: 9 },
        { at: 10, ease: "out", rotate: -54 },
        { at: 16, ease: "swing", rotate: -34 },
        { at: 20, ease: "out", rotate: 7 },
      ],
      part: "arm-right",
      settle: "swing",
    },
    {
      keys: [
        { at: 4, ease: "swing", rotate: 4 },
        { at: 10, ease: "swing", rotate: -4 },
        { at: 17, ease: "swing", rotate: 3 },
      ],
      part: "head",
      settle: "swing",
    },
    {
      keys: [
        { at: 4, ease: "swing", rotate: 7 },
        { at: 8, ease: "out", rotate: -18 },
        { at: 15, ease: "swing", rotate: 12 },
        { at: 19, ease: "out", rotate: -10 },
      ],
      part: "antenna-left",
      settle: "follow",
    },
    {
      keys: [
        { at: 5, ease: "swing", rotate: -4 },
        { at: 9, ease: "out", rotate: -12 },
        { at: 16, ease: "swing", rotate: 6 },
        { at: 20, ease: "out", rotate: 9 },
      ],
      part: "antenna-right",
      settle: "follow",
    },
    {
      keys: [
        { at: 4, ease: "swing", rotate: 5 },
        { at: 9, ease: "out", rotate: -15 },
        { at: 16, ease: "swing", rotate: 8 },
      ],
      part: "antenna",
      settle: "follow",
    },
    {
      keys: [
        { at: 4, ease: "swing", translate: [0, 2] },
        { at: 9, ease: "out", translate: [-1.6, 2.6] },
        { at: 16, ease: "swing", translate: [0, -3] },
        { at: 20, ease: "out", translate: [0, 1.4] },
      ],
      part: "folds",
      settle: "follow",
    },
    {
      keys: [
        { at: 4, ease: "swing", rotate: 9 },
        { at: 9, ease: "out", rotate: -7 },
        { at: 17, ease: "out", rotate: 11 },
      ],
      part: "tentacle-left",
      settle: "follow",
    },
    {
      keys: [
        { at: 5, ease: "swing", rotate: -4 },
        { at: 10, ease: "out", rotate: 7 },
        { at: 18, ease: "out", rotate: -4 },
      ],
      part: "tentacle-middle",
      settle: "follow",
    },
    {
      keys: [
        { at: 5, ease: "swing", rotate: -8 },
        { at: 11, ease: "out", rotate: 9 },
        { at: 18, ease: "out", rotate: -9 },
      ],
      part: "tentacle-right",
      settle: "follow",
    },
  ],
} as const;

export const BUDDY_ACTS = {
  blink: BLINK,
  cheer: CHEER,
  glance: GLANCE,
  hop: HOP,
  proud: PROUD,
  smile: SMILE,
  surprise: SURPRISE,
} as const;

export type BuddyActName = keyof typeof BUDDY_ACTS;
