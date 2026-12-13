import "server-only";

/** first must receive questions even on short days; last is optional. Rotate claims by lastAsked rather than studying order. */
export type PracticeClaims = {
  first: ReadonlySet<string>;
  prerequisites?: ReadonlySet<string>;
  courseStarts?: readonly string[];
  last: ReadonlySet<string>;
  /** When an earlier day's session last asked each skill, as a timestamp; never asked, absent. */
  lastAsked: ReadonlyMap<string, number>;
};

export const NO_PRACTICE_CLAIMS: PracticeClaims = {
  first: new Set(),
  last: new Set(),
  lastAsked: new Map(),
};
