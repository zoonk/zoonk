/* oxlint-disable no-magic-numbers -- A score, counted in beats. */
/** When things happen, in beats from the film's start. */
export const BEATS = {
  build: 23,
  end: 70,
  exam: { close: 67, drag: [61.9, 64.6], open: 60.5, right: 65 },
  goal: 18,
  out: 4.4,
  path: 24,
  plan: 32.6,
  scale: {
    close: 48.9,
    open: 39.6,
    right: 47,
    split: 46.5,
    taps: [42.4, 43, 43.6, 44.2, 44.8, 45.4],
  },
  sky: 14,
  start: 37.9,
  talk: {
    close: 59.2,
    open: 50.2,
    right: 57.4,
    /** Each word is tapped as the learner's voice says it. */
    taps: { en: [53.6, 53.9, 54.5, 54.8, 56.3, 56.6], pt: [53.6, 53.9, 54.4, 55.1, 55.7, 56.3] },
  },
  total: 78,
} as const;
