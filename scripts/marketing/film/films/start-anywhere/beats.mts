/* oxlint-disable no-magic-numbers -- A score, counted in beats. */
/** When things happen, in beats from the film's start. */
export const BEATS = {
  build: 25,
  end: 70,
  exam: { close: 66.8, open: 61.2, right: 65, tap: 64 },
  goal: 20,
  out: 5,
  path: 26,
  plan: 34.6,
  scale: { close: 50, open: 41.4, right: 48, split: 47.5, taps: [44, 44.5, 45, 45.5, 46, 46.5] },
  sky: 16,
  start: 39.5,
  talk: {
    close: 59.6,
    open: 51.4,
    right: 58.2,
    /** Each word is tapped as the learner's voice says it. */
    taps: { en: [54.5, 54.8, 55.4, 55.7, 57.2, 57.5], pt: [54.5, 54.8, 55.3, 56, 56.6, 57.2] },
  },
  total: 78,
} as const;
