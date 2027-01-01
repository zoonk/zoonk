import "server-only";
import { type Filter, type MessageDelivery, type SchoolMessage } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

type Copy = Pick<MessageDelivery, "childIds" | "personId" | "schoolId"> & {
  message: Pick<SchoolMessage, "fromFamily" | "senderId">;
};

/** Whose talk it is: the family's adult, and one of the staff or, with null, the school's own rules. */
export function getSides({ message: { fromFamily, senderId }, personId }: Copy): {
  adultId: string;
  staffId: string | null;
} {
  return fromFamily
    ? { adultId: senderId ?? "", staffId: personId }
    : { adultId: personId, staffId: senderId };
}

/**
 * All that two people said about the same children is one conversation, however many talks they began. `first` is the
 * message one of those talks began with, and `own` are its reader's ids.
 */
export function toConversationKey({
  first,
  own,
}: {
  first: Copy;
  own: ReadonlySet<string>;
}): string {
  const { adultId, staffId } = getSides(first);

  return [first.schoolId, own.has(adultId) ? staffId : adultId, ...first.childIds.toSorted()].join(
    ",",
  );
}

/** The talks of the conversation one message is in, by the same rule as `toConversationKey`. */
export async function listTalkIds({
  copy,
  db,
  readerId,
}: {
  copy: Copy & Pick<MessageDelivery, "talkId">;
  db: SchoolsDb;
  readerId: string;
}): Promise<string[]> {
  const { childIds, talkId } = copy;
  const { adultId } = getSides(copy);
  const isFamily = adultId === readerId;

  const began = { threadId: { isNull: true as const } };

  const first = isFamily
    ? await db.query.messageDeliveries.findFirst({
        where: { message: began, talkId },
        with: { message: true },
      })
    : null;

  const staffId = isFamily ? getSides(first ?? copy).staffId : readerId;

  const sent: Filter<"messageDeliveries">[] = [
    { message: { fromFamily: false, senderId: staffId ?? { isNull: true } }, personId: adultId },
    ...(staffId ? [{ message: { fromFamily: true, senderId: adultId }, personId: staffId }] : []),
  ];

  const copies = await db.query.messageDeliveries.findMany({
    columns: { talkId: true },
    where: {
      AND: [
        { OR: sent },
        // What the school's own rules began stays with the school, whoever of the office went on with it.
        ...(isFamily ? [{ message: began }] : []),
      ],
      childIds: { arrayContained: [...childIds], arrayContains: [...childIds] },
    },
  });

  return [...new Set([talkId, ...copies.map((one) => one.talkId)])];
}
