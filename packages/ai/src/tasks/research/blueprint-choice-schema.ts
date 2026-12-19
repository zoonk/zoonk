import { z } from "zod";
import { citedMany } from "./cited-passages";

/** Options candidates take only as their whole pick, such as one that fills every place alone. */
const fixedPickSchema = z.object({ ...citedMany, options: z.array(z.string()) });

/**
 * A choice whose candidates take several of its options; `fixedPicks` is empty when any combine.
 * `take` is the most each takes, and `fewest` the least when candidates choose how many.
 */
export const choiceGroupSchema = z.object({
  ...citedMany,
  fewest: z.number().int().nullable(),
  fixedPicks: z.array(fixedPickSchema),
  name: z.string(),
  take: z.number().int(),
});
