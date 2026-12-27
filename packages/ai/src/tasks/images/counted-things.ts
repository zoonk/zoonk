import { z } from "zod";

/** What a child counts on their fingers. */
export const MOST_COUNTED = 10;
const MOST_GROUPS = 2;

/**
 * A picture where how many matters. A model draws three when asked for four, so it draws the thing alone, once,
 * and code repeats it.
 */
export const countedThingsSchema = z.object({
  /** How many there are, in the groups a child sees apart: 2 and 1 more. */
  groups: z.array(z.int().min(1).max(MOST_COUNTED)).min(1).max(MOST_GROUPS),
  /** One of them alone, in English, in a few plain words with its color. */
  look: z.string().min(1),
});

export type CountedThings = z.infer<typeof countedThingsSchema>;

export function countThings({ groups }: CountedThings): number {
  return groups.reduce((total, group) => total + group, 0);
}

export function describeCounted({ groups, look }: CountedThings): string {
  return `${look}, repeated ${groups.join(" and then, apart from them, ")} times`;
}
