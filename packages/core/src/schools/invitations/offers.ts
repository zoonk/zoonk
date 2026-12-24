import { z } from "zod";

/**
 * What an invitation was made for: the very roles, by the id of each row, and the phone or address of its adult's
 * that a code goes to before it opens. A family's opens no role, and nobody we can't reach has a code to give.
 */
const offersSchema = z.object({
  holderId: z.string().nullable().default(null),
  roleIds: z.array(z.string()),
});

export type Offers = z.output<typeof offersSchema>;

export function readOffers(stored: unknown): Offers {
  const read = offersSchema.safeParse(stored);
  return read.success ? read.data : { holderId: null, roleIds: [] };
}
