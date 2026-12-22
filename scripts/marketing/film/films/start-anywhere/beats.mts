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
  scale: { close: 44.4, land: 37.4, open: 36, right: 43.2, split: 42.4, taps: [39.6, 41] },
  sky: 12,
  start: 34.2,
  talk: {
    close: 56.5,
    land: 48.5,
    leave: 46.9,
    /** When the next star lights up in the sky, before the camera leaves for it. */
    lit: 45.8,
    open: 47.7,
    right: 55.1,
    /** Each word is tapped as the learner's voice says it. */
    taps: { en: [51.4, 51.7, 52.3, 52.6, 54.1, 54.4], pt: [51.4, 51.7, 52.2, 52.9, 53.5, 54.1] },
  },
  total: 74,
} as const;
