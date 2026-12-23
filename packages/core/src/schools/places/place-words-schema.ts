import { z } from "zod";

const label = z.string().min(1);

/** A count in every plural form a language has, each with {count}. */
const counted = z
  .partialRecord(z.enum(["few", "many", "one", "other", "two", "zero"]), label)
  .refine((forms) => forms.other, "A count needs its `other` form");

/**
 * Whole labels, as they stand alone on a screen. A noun from here never goes inside one of our
 * sentences: its gender, article or plural would be wrong in some language. A phrase that needs
 * the noun ("Close the term") is here whole.
 */
const wordsSchema = z.strictObject({
  closeTerm: label,
  council: label,
  finalMark: label,
  grade: label,
  guardian: label,
  mark: label,
  marks: label,
  myMarks: label,
  passMark: label,
  principal: label,
  reportCard: label,
  term: label,
  terms: counted,
  thisTerm: label,
});
export type Words = z.infer<typeof wordsSchema>;

export const placeWordsSchema = z.record(z.string().min(2), wordsSchema.partial());
export type PlaceWords = z.infer<typeof placeWordsSchema>;
