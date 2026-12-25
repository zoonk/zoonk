import { randomUUID } from "node:crypto";
import { foundRow, tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { type DeliveryTry } from "../messages/delivery-tries";
import { toJson } from "../work/to-json";

/** One adult's copy of a question the school itself asked about their child, as it went to their first address. */
export async function askFamily(
  { personId: childId, schoolId }: { personId: string; schoolId: string },
  adultId: string,
): Promise<string> {
  const delivery = await workInSchool(schoolId, async ({ db }) => {
    const { channel, id: contactId } = foundRow(
      await db.query.contacts.findFirst({
        orderBy: { createdAt: "asc" },
        where: { personId: adultId },
      }),
    );

    const tried: DeliveryTry = {
      at: new Date(),
      channel,
      contactId,
      id: randomUUID(),
      providerId: null,
      result: "sent",
    };

    const message = await db
      .insert(tables.schoolMessages)
      .values({ aboutId: childId, language: "en", words: "Is Ava coming today?" })
      .returning({ id: tables.schoolMessages.id })
      .then(foundRow);

    return db
      .insert(tables.messageDeliveries)
      .values({
        childIds: [childId],
        messageId: message.id,
        personId: adultId,
        tries: toJson([tried]),
      })
      .returning({ id: tables.messageDeliveries.id })
      .then(foundRow);
  });

  return delivery?.id ?? "";
}
