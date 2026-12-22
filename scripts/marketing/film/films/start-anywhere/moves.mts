/** What the captures and the film both count: the scale's swing, and the ball's angle in degrees. */
export const SWING = { steps: 14 } as const;

/** The finger starts at one angle, slides past the best one and comes back to it. */
export const SLIDE = { best: 45, from: 30, past: 66 };
