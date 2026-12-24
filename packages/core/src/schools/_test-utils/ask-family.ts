import { randomUUID } from "node:crypto";
import { workInSchool } from "../access/work-in-school";
import { type DeliveryTry } from "../messages/delivery-tries";
import { toJson } from "../work/to-json";

/** One adult's copy of a question the school itself asked about their child, as it went to their first address. */
export async function askFamily(
  { personId: childId, schoolId }: { personId: string; schoolId: string },
  adultId: string,
): Promise<string> {
  const delivery = await workInSchool(schoolId, async ({ db }) => {
    const { channel, id: contactId } = await db.contact.findFirstOrThrow({
      orderBy: { createdAt: "asc" },
      where: { personId: adultId },
    });

    const tried: DeliveryTry = {
      at: new Date(),
      channel,
      contactId,
      id: randomUUID(),
      providerId: null,
      result: "sent",
    };

    return db.messageDelivery.create({
      data: {
        childIds: [childId],
        message: { create: { aboutId: childId, language: "en", words: "Is Ava coming today?" } },
        person: { connect: { id: adultId } },
        tries: toJson([tried]),
      },
    });
  });

  return delivery?.id ?? "";
}
