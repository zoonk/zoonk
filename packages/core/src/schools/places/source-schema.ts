import { z } from "zod";

/**
 * Where a rule was read. A value with no source isn't law: it's a common starting point, and the
 * school decides.
 */
export const sourceSchema = z.strictObject({
  at: z.string().optional(),
  readOn: z.iso.date(),
  url: z.url(),
});
export type Source = z.infer<typeof sourceSchema>;
