import { z } from "zod";
import { COLUMN_KINDS } from "./cell";
import { cellSchema } from "./cell-schema";

/** One mark that counts in a term: whose place in which class, in which column, and how much it weighs. */
const contributionSchema = z.object({
  assignmentId: z.string().nullable(),
  cell: cellSchema,
  columnId: z.string(),
  enrollmentId: z.string(),
  kind: z.enum(COLUMN_KINDS),
  /** The line of the report it's on, for a skill or a habit. */
  line: z.string().nullable().default(null),
  title: z.string(),
  weight: z.number(),
});

export type Contribution = z.output<typeof contributionSchema>;

/**
 * A closed term as it was written down, with everything its result was made from. Nothing live explains it:
 * a column that's renamed, weighed again or taken out moves nothing here. Only `changeClosed` does.
 */
export const closedTermSchema = z.object({
  /** The grade they earned it in, whose scale it's on, whatever grade they're in now. */
  gradeKey: z.string(),
  /** In the columns' order. What they didn't owe isn't there. */
  parts: z.array(contributionSchema),
  value: z.number().nullable(),
});

export type ClosedTerm = z.output<typeof closedTermSchema>;
