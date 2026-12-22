/** What the captures and the film both count: the scale's swing, and the ball's angle in degrees. */
export const SWING = { steps: 14 } as const;

/**
 * The slider each exam lesson moves: past the answer and back to it. The SAT has compound growth but no
 * physics, and the Enem has both, so each language gets a curve its exam would ask about.
 */
export const SLIDE = {
  en: { best: 7, from: 5, past: 11, step: 0.5, view: "store#move.formulaModel" },
  pt: { best: 45, from: 30, past: 66, step: 1, view: "store#move.formulaModel-simulation" },
};
