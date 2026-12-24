import { type TransactionClient } from "@zoonk/db";
import { systemDb } from "../../access/system-db";
import { oweMessages } from "../../messages/owe-message";

/**
 * Another way in for whoever was already invited at an email that turned out to be wrong, since the first one ended
 * with it. Whoever wasn't invited yet gets their first one at the new email by itself.
 */
export async function inviteNewEmails(
  tx: TransactionClient,
  given: { about: string; organizationId: string; personIds: readonly string[] },
): Promise<void> {
  const invited = await systemDb(tx, given.organizationId).teamsPerson.findMany({
    select: { id: true },
    where: {
      email: { not: null },
      id: { in: [...given.personIds] },
      leftOn: null,
      messages: { some: { kind: "invite", sentAt: { not: null } } },
      userId: null,
    },
  });

  await oweMessages(tx, {
    about: given.about,
    kind: "invite",
    personIds: invited.map(({ id }) => id),
  });
}
