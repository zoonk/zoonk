import { z } from "zod";

/** A goal and the situation it's from, the hardest first. No count and no person. */
export const hardTopicsSchema = z.array(z.object({ goal: z.string(), title: z.string() }));

export type HardTopic = z.output<typeof hardTopicsSchema>[number];
