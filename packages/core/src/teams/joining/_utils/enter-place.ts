import "server-only";
import { type Filter, type TransactionClient, eq, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { systemDb } from "../../access/system-db";
import { type OpenedStay, openStay } from "../../people/stays";
import { countEarlier } from "../../work/count-earlier";
import { type Account } from "./read-account";

/** Its email is one they proved. */
export type Entering = Pick<Account, "email" | "id">;

/** Who this account is where it's asked, by the email it logs in with while nobody has logged in as them. */
export function theirPlace({ email, id: userId }: Entering) {
  return {
    OR: [{ userId }, { email, userId: { isNull: true } }],
    leftOn: { isNull: true },
  } satisfies Filter<"teamsPeople">;
}

/**
 * Whoever the company has by this account's email comes in with it, under the company's lock. Null for whoever it
 * doesn't have, and `notYet` while nobody said yes to them.
 */
export async function enterPlace(
  tx: TransactionClient,
  {
    account,
    locale,
    now,
    organizationId,
  }: { account: Entering; locale: SupportedLocale; now: Date; organizationId: string },
): Promise<OpenedStay | null> {
  const client = systemDb(tx, organizationId);
  const person = await client.query.teamsPeople.findFirst({ where: theirPlace(account) });

  if (!person) {
    return null;
  }

  const { id: personId } = person;

  if (!person.userId) {
    await client
      .update(tables.teamsPeople)
      .set({ language: person.language ?? locale, userId: account.id })
      .where(eq(tables.teamsPeople.id, personId));

    await (person.approvedAt &&
      countEarlier(tx, { now, organizationId, personId, userId: account.id }));
  }

  return openStay(tx, { now, organizationId, personId });
}
