import "server-only";
import { type TeamsPerson, type TransactionClient, eq, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { systemDb } from "../../access/system-db";
import { type OpenedStay, openStay } from "../../people/stays";
import { countEarlier } from "../../work/count-earlier";
import { joinEntries } from "./join-entries";

/**
 * Whoever the company invited comes in with this account, under the company's lock. An invitation is a yes, so an account
 * that asked to join before, or was let in, goes on as one person with it.
 */
export async function enterInvited(
  tx: TransactionClient,
  {
    invited,
    locale,
    now,
    organizationId,
    userId,
  }: {
    invited: TeamsPerson;
    locale: SupportedLocale;
    now: Date;
    organizationId: string;
    userId: string;
  },
): Promise<OpenedStay> {
  const client = systemDb(tx, organizationId);
  const personId = invited.id;

  const mine = await client.query.teamsPeople.findFirst({
    where: { leftOn: { isNull: true }, userId },
  });

  if (mine) {
    return joinEntries(tx, { invited, mine, now, organizationId, userId });
  }

  await client
    .update(tables.teamsPeople)
    .set({ language: invited.language ?? locale, userId })
    .where(eq(tables.teamsPeople.id, personId));

  await countEarlier(tx, { now, organizationId, personId, userId });
  return openStay(tx, { now, organizationId, personId });
}
