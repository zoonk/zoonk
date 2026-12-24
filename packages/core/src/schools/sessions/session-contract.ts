import { z } from "zod";

/** What a child's or a family's device keeps, and sends with every request in `x-zoonk-school-session`. */
export const startedSessionSchema = z.object({ endsAt: z.iso.datetime(), token: z.string() });

export function toStartedSession({
  endsAt,
  token,
}: {
  endsAt: Date;
  token: string;
}): z.output<typeof startedSessionSchema> {
  return { endsAt: endsAt.toISOString(), token };
}
