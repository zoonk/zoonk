import { type TransactionClient } from "@zoonk/db";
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
  const invited = await systemDb(tx, given.organizationId).query.teamsPeople.findMany({
    columns: { id: true },
    where: {
      email: { isNotNull: true },
      id: { in: [...given.personIds] },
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
