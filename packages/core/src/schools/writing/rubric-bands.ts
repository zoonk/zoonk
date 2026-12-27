import { type Localized } from "../places/place-schema";

export type WritingBand = "children" | "teens" | "youngTeens";

export type ReadyPoint = {
  /**
   * Codes from official curricula that ask for this. Only the ones in the class's own curriculum, at its
   * grade, are ever shown, so nothing here says whose each is.
   */
  codes: readonly string[];
  criterion: Localized;
  /** What doing it fully looks like at this age, which is the top step. */
  description: Localized;
  /** What it's called in code, whatever its words become. Changing what a step asks for takes a new one. */
  key: string;
  /** What each step under it looks like, from almost there to not there yet. */
  steps: readonly [Localized, Localized, Localized];
};

export type RubricsByBand = Record<WritingBand, readonly [ReadyPoint, ReadyPoint]>;

/** A poem shares none of its points with the other kinds: these and its own spelling. */
export type PoemRubrics = Record<WritingBand, readonly [ReadyPoint, ReadyPoint, ReadyPoint]>;
