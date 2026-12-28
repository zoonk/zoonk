import { type Contact } from "@zoonk/db";

/** The address an adult's invitation goes to: the first the school may still write to. */
export function findEmail(
  contacts: readonly Pick<Contact, "address" | "channel" | "stoppedAt">[],
): string | null {
  const found = contacts.find(({ channel, stoppedAt }) => channel === "email" && !stoppedAt);
  return found?.address.toLowerCase() ?? null;
}
