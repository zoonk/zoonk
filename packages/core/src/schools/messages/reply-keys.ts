import "server-only";
import { type Filter, db, desc, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { findOpenCase } from "../absences/settle-absence";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { digestSecret } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { type SendOutcome } from "./channels/channel";
import { type DeliveryTry } from "./delivery-tries";
import { readAsks } from "./message-asks";
import { isLetter } from "./message-audience";

/** As long as a message's own link works. */
const ANSWERS_FOR_DAYS = 30;

const offerSchema = z.object({ deliveryId: z.string(), way: z.int().min(0) });

export const digestPhone = (phone: string) => digestSecret(`reply-phone:${phone}`);
const digestTry = (tryId: string) => digestSecret(`reply-try:${tryId}`);

/**
 * An answer by text or WhatsApp arrives with a phone and no school. This keeps which messages may be answered from
 * it, one for each, written before the message leaves: one we forgot would make another look like the only one.
 */
export async function expectReply({
  db: client,
  deliveryId,
  personId,
  phone,
  tried,
  way,
}: {
  db: SchoolsDb;
  deliveryId: string;
  personId: string;
  phone: string;
  tried: DeliveryTry;
  /** Which of the copy's tries it is. */
  way: number;
}): Promise<void> {
  await client
    .insert(tables.schoolKeys)
    .values({
      digest: digestTry(tried.id),
      endsAt: new Date(tried.at.getTime() + ANSWERS_FOR_DAYS * MS_PER_DAY),
      kind: "reply",
      offers: { deliveryId, way },
      personId,
      phone: digestPhone(phone),
    });
}

/** One that never got to the phone has no answer, and one that did may be answered from the number it really has. */
export async function settleReply({
  db: client,
  outcome: { phone, result },
  tryId,
}: {
  db: SchoolsDb;
  outcome: { phone?: string; result: SendOutcome["result"] };
  tryId: string;
}): Promise<void> {
  const where = { digest: digestTry(tryId) } satisfies Filter<"schoolKeys">;

  if (result !== "sent" && result !== "unknown") {
    await client.delete(tables.schoolKeys).where(matching.schoolKeys(where));
  } else if (phone) {
    await client
      .update(tables.schoolKeys)
      .set({ phone: digestPhone(phone) })
      .where(matching.schoolKeys(where));
  }
}

function readDeliveries(client: SchoolsDb, ids: string[]) {
  return client.query.messageDeliveries.findMany({
    where: { id: { in: ids } },
    with: { message: { with: { absence: true } } },
  });
}

/** A copy a phone got, by the try that brought it. */
export type GotCopy = {
  delivery: Awaited<ReturnType<typeof readDeliveries>>[number];
  /** Nobody can take a time anymore from the teacher it asks to meet. */
  isTooLate: boolean;
  /** When anybody last wrote in its talk, letters aside. Null where it's no talk with a person. */
  lastWordAt: Date | null;
  schoolId: string;
  /** Today, by that school's clock. */
  today: Date;
  /** Those of its children with a case somebody at school still looks into. */
  withCase: string[];
  way: number;
};

/** Every copy that may be answered from this phone, in every school that wrote to it, the newest first. */
export async function listGot({ now, phone }: { now: Date; phone: string }): Promise<GotCopy[]> {
  const keys = await db.query.schoolKeys.findMany({
    orderBy: (row) => [desc(row.endsAt), desc(row.id)],
    where: { endsAt: { gt: now }, kind: "reply", phone: digestPhone(phone) },
  });

  const sent = keys.map(({ offers, schoolId }) => ({ ...offerSchema.parse(offers), schoolId }));

  const found = await Promise.all(
    [...Map.groupBy(sent, ({ schoolId }) => schoolId)].map(([schoolId, ofSchool]) =>
      workInSchool(schoolId, async ({ db: client, school }) => {
        const deliveries = await readDeliveries(
          client,
          ofSchool.map(({ deliveryId }) => deliveryId),
        );

        const said = await client.query.messageDeliveries.findMany({
          orderBy: { message: { createdAt: "asc" } },
          where: { talkId: { in: deliveries.map(({ talkId }) => talkId) } },
          with: { message: { columns: { audience: true, createdAt: true, senderId: true } } },
        });

        const lastWord = new Map(
          said
            .filter(({ message }) => message.senderId !== null && !isLetter(message))
            .map(({ message, talkId }) => [talkId, message.createdAt]),
        );

        const times = await client
          .selectDistinctOn([tables.meetingSlots.teacherId], {
            teacherId: tables.meetingSlots.teacherId,
          })
          .from(tables.meetingSlots)
          .where(matching.meetingSlots({ startsAt: { gt: now }, takenById: { isNull: true } }));

        const withCase = new Set<string>();

        for (const childId of new Set(deliveries.flatMap(({ childIds }) => childIds))) {
          // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
          if (await findOpenCase({ childId, db: client, now, school })) {
            withCase.add(childId);
          }
        }

        const isTooLate = ({ asks: stored }: { asks: unknown }) => {
          const asks = readAsks(stored);

          return (
            asks?.kind === "meeting" && !times.some(({ teacherId }) => teacherId === asks.teacherId)
          );
        };

        return deliveries.map((delivery) => ({
          delivery,
          isTooLate: isTooLate(delivery.message),
          lastWordAt: lastWord.get(delivery.talkId) ?? null,
          today: getSchoolDay({ now, timeZone: school.timeZone }),
          withCase: delivery.childIds.filter((childId) => withCase.has(childId)),
        }));
      }),
    ),
  );

  const byId = new Map(found.flatMap((rows) => rows ?? []).map((row) => [row.delivery.id, row]));

  return sent.flatMap(({ deliveryId, schoolId, way }) => {
    const got = byId.get(deliveryId);
    return got ? [{ ...got, schoolId, way }] : [];
  });
}

/** Keys past their end find nothing already. This takes them out. */
export async function forgetSent(now: Date): Promise<number> {
  const { rowCount } = await db
    .delete(tables.schoolKeys)
    .where(matching.schoolKeys({ endsAt: { lt: now }, kind: "reply" }));

  return rowCount ?? 0;
}
