import { randomUUID } from "node:crypto";
import { text } from "node:stream/consumers";
import { prisma } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { startCase } from "../src/schools/absences/hold-absence";
import { workInSchool } from "../src/schools/access/work-in-school";
import { toDate } from "../src/schools/day/day-date";
import { type DeliveryTry } from "../src/schools/messages/delivery-tries";
import { type MessageAsks } from "../src/schools/messages/message-asks";
import { listFamilies, writeMessage } from "../src/schools/messages/write-message";
import { makeDeliveryLink } from "../src/schools/sessions/delivery-link";
import { toJson } from "../src/schools/work/to-json";

export type FamilyMessage = {
  asks: MessageAsks | null;
  childId: string;
  language?: string;
  schoolId: string;
  /** Null for what the school's own rules send. */
  senderId?: string | null;
  translations?: Record<string, { options: string[]; words: string }>;
  words: string;
};

/**
 * Writes a message to a child's family as if it had gone out, for the browser suites, which run outside core's
 * server code and send nothing. Answers with each adult's link, which only their phone would have.
 */
async function write({
  asks,
  childId,
  language = "en",
  schoolId,
  senderId = null,
  translations = {},
  words,
}: FamilyMessage) {
  const now = new Date();

  return workInSchool(schoolId, async ({ db, school }) => {
    const today = toDate(getIsoDay({ now, timeZone: school.timeZone }));

    const absence =
      asks?.kind === "absence"
        ? await db.absence.create({
            data: {
              day: today,
              personId: childId,
              ...startCase([{ at: now, personId: null, step: "away" }]),
            },
          })
        : null;

    const { recipients } = await listFamilies(db, [childId]);

    const messageId = await writeMessage({
      db,
      dueAt: now,
      message: {
        aboutId: childId,
        absenceId: absence?.id,
        asks,
        isUrgent: absence !== null,
        language,
        senderId,
        words,
      },
      recipients,
      school,
    });

    await db.schoolMessage.update({
      data: { translations: toJson(translations) },
      where: { id: messageId },
    });

    const deliveries = await db.messageDelivery.findMany({
      include: { person: { include: { contacts: { orderBy: { createdAt: "asc" }, take: 1 } } } },
      where: { messageId: messageId ?? "" },
    });

    for (const { id, person } of deliveries) {
      const tries: DeliveryTry[] = person.contacts.map(({ channel, id: contactId }) => ({
        at: now,
        channel,
        contactId,
        id: randomUUID(),
        providerId: null,
        result: "sent",
      }));

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db.messageDelivery.update({
        data: { state: "sent", tries: toJson(tries) },
        where: { id },
      });
    }

    return deliveries.map(({ id, personId }) => ({
      deliveryId: id,
      link: makeDeliveryLink({ deliveryId: id, now, schoolId, way: 0 }),
      personId,
    }));
  });
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The suite's own helper wrote it.
const written = await write(JSON.parse(await text(process.stdin)) as FamilyMessage);
process.stdout.write(JSON.stringify(written));
await prisma.$disconnect();
