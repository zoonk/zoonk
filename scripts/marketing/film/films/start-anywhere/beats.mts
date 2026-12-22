/* oxlint-disable no-magic-numbers -- A score, counted in beats. */
/** When things happen, in beats from the film's start. */
export const BEATS = {
  build: 23,
  end: 71,
  exam: { answer: 65.1, close: 68.1, drag: [62.8, 64.6], open: 61.4, right: 66.4 },
  goal: 18,
  out: 4.4,
  path: 24,
  plan: 32.6,
  scale: {
    close: 49.9,
    open: 40.6,
    right: 48,
    split: 47.5,
    taps: [43.4, 44, 44.6, 45.2, 45.8, 46.4],
  },
  sky: 14,
  start: 38.9,
  talk: {
    close: 60.2,
    open: 51.2,
    right: 58.7,
    /** Each word is tapped as the learner's voice says it. */
    taps: { en: [55, 55.3, 55.9, 56.2, 57.7, 58], pt: [55, 55.3, 55.8, 56.5, 57.1, 57.7] },
  },
  total: 78,
} as const;
