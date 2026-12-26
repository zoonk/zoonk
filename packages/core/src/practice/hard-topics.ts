import { z } from "zod";

/** No count and no person. */
export const hardTopicsSchema = z.array(z.object({ goal: z.string(), title: z.string() }));

export type HardTopic = z.output<typeof hardTopicsSchema>[number];
