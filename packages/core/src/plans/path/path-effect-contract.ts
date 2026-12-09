import { z } from "zod";

export const pathEffectSchema = z
  .object({
    lessonsAdded: z.int().nonnegative(),
    lessonsRemoved: z.int().nonnegative(),
    topics: z.array(z.string()),
  })
  .meta({ id: "PathEffect" });

export type PathEffect = z.infer<typeof pathEffectSchema>;
