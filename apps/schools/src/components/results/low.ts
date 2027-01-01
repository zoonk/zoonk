/**
 * Under this share a grade needs help with something. It's the only mark on a school's results: what's low is found
 * at a glance, and nothing else is colored.
 */
const LOW_SHARE = 0.7;

export const isLow = (share: number | null) => share !== null && share < LOW_SHARE;
