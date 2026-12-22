/* oxlint-disable no-magic-numbers -- A score, counted in beats. */
/** When things happen, in beats from the film's start. */
export const BEATS = {
  build: 20,
  end: 68,
  exam: {
    close: 65.6,
    land: 60.4,
    leave: 58.9,
    lit: 57.8,
    open: 59.6,
    right: 64.3,
    slide: [61.2, 63.8],
  },
  goal: 16,
  out: 3.4,
  path: 21,
  plan: 29.2,
  scale: { close: 44.4, land: 37.4, open: 36, right: 43.3, split: 42.7, taps: [39.2, 40.5] },
  sky: 12,
  start: 34.2,
  talk: {
    close: 56.6,
    land: 48.5,
    leave: 46.9,
    /** When the next star lights up in the sky, before the camera leaves for it. */
    lit: 45.8,
    open: 47.7,
    right: 55.3,
    /** Each word is tapped as the learner's voice says it. */
    taps: { en: [51.6, 51.9, 52.5, 52.8, 54.3, 54.6], pt: [51.6, 51.9, 52.4, 53.1, 53.7, 54.3] },
  },
  total: 74,
} as const;
