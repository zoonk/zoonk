import { type TransactionClient, tables } from "@zoonk/db";
import { matching } from "../../access/matching";
import { systemDb } from "../../access/system-db";
import { oweMessages } from "../../messages/owe-message";

/**
 * The first invitation ended with the wrong email it went to. Whoever wasn't invited yet gets their first one
 * at the new email by itself.
 */
export async function inviteNewEmails(
  tx: TransactionClient,
  given: { about: string; organizationId: string; personIds: readonly string[] },
): Promise<void> {
  const db = systemDb(tx, given.organizationId);
  const personId = { in: [...given.personIds] };

  // An old link leads to the newest one, and whoever holds these isn't who it's for.
  await db
    .update(tables.teamsMessages)
    .set({ inviteDigest: null })
    .where(matching.teamsMessages({ inviteDigest: { isNotNull: true }, personId }));

  const invited = await db.query.teamsPeople.findMany({
    columns: { id: true },
    where: {
      email: { isNotNull: true },
      id: personId,
      leftOn: { isNull: true },
      messages: { kind: "invite", sentAt: { isNotNull: true } },
      userId: { isNull: true },
    },
  });

  await oweMessages(tx, {
    about: given.about,
    kind: "invite",
    personIds: invited.map(({ id }) => id),
  });
}
