import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { digestSecret } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { type SendOutcome } from "./channels/channel";
import { type DeliveryTry, readTries } from "./delivery-tries";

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
  db,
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
  await db.schoolKey.createMany({
    data: {
      digest: digestTry(tried.id),
      endsAt: new Date(tried.at.getTime() + ANSWERS_FOR_DAYS * MS_PER_DAY),
      kind: "reply",
      offers: { deliveryId, way },
      personId,
      phone: digestPhone(phone),
    },
  });
}

/** One that never got to the phone has no answer, and one that did may be answered from the number it really has. */
export async function settleReply({
  db,
  outcome: { phone, result },
  tryId,
}: {
  db: SchoolsDb;
  outcome: { phone?: string; result: SendOutcome["result"] };
  tryId: string;
}): Promise<void> {
  const where = { digest: digestTry(tryId) };

  if (result !== "sent" && result !== "unknown") {
    await db.schoolKey.deleteMany({ where });
  } else if (phone) {
    await db.schoolKey.updateMany({ data: { phone: digestPhone(phone) }, where });
  }
}

/** A message a phone got, which what it sends us may be about. */
export type Answerable = {
  /** The children it's for, always written the same way. */
  about: string;
  deliveryId: string;
  /** The provider's own name for it, which an answer quotes. */
  providerId: string | null;
  schoolId: string;
  /** The first message of its talk, so more words in one talk are one thing to answer. */
  talkId: string;
  way: number;
};

/** Every message that may be answered from this phone, in every school that wrote to it, the newest first. */
export async function listAnswerable(phone: string): Promise<Answerable[]> {
  const keys = await prisma.schoolKey.findMany({
    orderBy: [{ endsAt: "desc" }, { id: "desc" }],
    where: { endsAt: { gt: new Date() }, kind: "reply", phone: digestPhone(phone) },
  });

  const sent = keys.map(({ offers, schoolId }) => ({ ...offerSchema.parse(offers), schoolId }));

  const found = await Promise.all(
    [...Map.groupBy(sent, ({ schoolId }) => schoolId)].map(([schoolId, ofSchool]) =>
      workInSchool(schoolId, ({ db }) =>
        db.messageDelivery.findMany({
          include: { message: { select: { threadId: true } } },
          where: { id: { in: ofSchool.map(({ deliveryId }) => deliveryId) } },
        }),
      ),
    ),
  );

  const deliveries = new Map(found.flatMap((rows) => rows ?? []).map((row) => [row.id, row]));

  return sent.flatMap((one) => {
    const delivery = deliveries.get(one.deliveryId);

    return delivery
      ? [
          {
            ...one,
            about: delivery.childIds.toSorted().join(","),
            providerId: readTries(delivery.tries)[one.way]?.providerId ?? null,
            talkId: delivery.message.threadId ?? delivery.messageId,
          },
        ]
      : [];
  });
}

/** Keys past their end find nothing already. This takes them out. */
export async function forgetSent(now: Date): Promise<number> {
  const { count } = await prisma.schoolKey.deleteMany({
    where: { endsAt: { lt: now }, kind: "reply" },
  });

  return count;
}
