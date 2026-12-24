import { type Contact } from "@zoonk/db";
import { z } from "zod";

const CHANNELS = ["call", "email", "text", "whatsapp"] as const satisfies Contact["channel"][];

/**
 * `busy`: the provider took nothing for now. `gone`: nobody has that address. `returned`: this one came back,
 * and the next may not. `stopped`: they asked us not to write there. `unknown`: nobody ever said.
 */
export const TRY_RESULTS = [
  "busy",
  "gone",
  "refused",
  "returned",
  "sent",
  "stopped",
  "unknown",
] as const;
export type TryResult = (typeof TRY_RESULTS)[number];

/** `MessageDelivery.tries`, oldest first. Each is written before it's sent, and its id goes with it. */
const triesSchema = z.array(
  z.object({
    at: z.coerce.date(),
    channel: z.enum(CHANNELS),
    contactId: z.string(),
    id: z.string(),
    /** The provider's own name for it, which an answer quotes. */
    providerId: z.string().nullable(),
    /** Null while it's on its way out. */
    result: z.enum(TRY_RESULTS).nullable(),
  }),
);

export type DeliveryTry = z.output<typeof triesSchema>[number];

export function readTries(stored: unknown): DeliveryTry[] {
  return triesSchema.parse(stored);
}
