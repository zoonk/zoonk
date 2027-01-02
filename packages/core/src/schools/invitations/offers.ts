import { z } from "zod";

/**
 * What an invitation was made for: the jobs it opens, and the phone or address of its adult's that a code goes to
 * before it opens. A family's opens no job, and nobody we can't reach has a code to give.
 */
const offersSchema = z.object({
  /** The address it went to by email. The link in that email shows whoever opens it has the mailbox. */
  emailedTo: z.string().nullable().default(null),
  holderId: z.string().nullable().default(null),
  roles: z.array(z.string()),
});

export type Offers = z.output<typeof offersSchema>;

export function readOffers(stored: unknown): Offers {
  const read = offersSchema.safeParse(stored);
  return read.success ? read.data : { emailedTo: null, holderId: null, roles: [] };
}
