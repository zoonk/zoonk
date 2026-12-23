import { z } from "zod";

/** The very roles an invitation was made for, by the id of each row. A family's opens none. */
const offersSchema = z.object({ roleIds: z.array(z.string()) });

export type Offers = z.infer<typeof offersSchema>;

export function readOffers(stored: unknown): string[] {
  const read = offersSchema.safeParse(stored);
  return read.success ? read.data.roleIds : [];
}
