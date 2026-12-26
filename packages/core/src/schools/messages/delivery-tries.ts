import { type Contact } from "@zoonk/db";
import { z } from "zod";

const CHANNELS = ["call", "email", "text", "whatsapp"] as const satisfies Contact["channel"][];

/**
 * `busy`: the provider took nothing for now. `gone`: nobody has that address. `returned`: this one came back,
 * and the next may not. `stopped`: they asked us not to write there. `unknown`: nobody ever said.
 */
const TRY_RESULTS = ["busy", "gone", "refused", "returned", "sent", "stopped", "unknown"] as const;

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
    /** When whoever got it said "stop" on its own page, which may take that back and nobody else's stop. */
    stoppedAt: z.coerce.date().optional(),
  }),
);

export type DeliveryTry = z.output<typeof triesSchema>[number];

/** Long enough to take back a "stop" on the page it was tapped on. */
const UNDO_STOP_MS = 600_000;

/** Whether the stop in force is the one said on this try's page just now. One the school made since isn't. */
export function isOwnStop({
  contact,
  now,
  tried,
}: {
  contact: Pick<Contact, "stoppedAt">;
  now: Date;
  tried: DeliveryTry;
}): boolean {
  const { stoppedAt } = tried;

  return (
    stoppedAt !== undefined &&
    contact.stoppedAt?.getTime() === stoppedAt.getTime() &&
    now.getTime() - stoppedAt.getTime() < UNDO_STOP_MS
  );
}

export function readTries(stored: unknown): DeliveryTry[] {
  return triesSchema.parse(stored);
}
