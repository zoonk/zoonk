import "server-only";
import { type Filter, type MessageDelivery, type SchoolMessage } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";

type Copy = Pick<MessageDelivery, "childIds" | "personId" | "schoolId"> & {
  message: Pick<SchoolMessage, "fromFamily" | "senderId">;
};

type Sides = {
  /** Of the child's family. */
  adultId: string;
  /** Whoever at the school, and null for what its own rules say. */
  staffId: string | null;
};

export function getSides({ message: { fromFamily, senderId }, personId }: Copy): Sides {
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
  const otherId = own.has(adultId) ? staffId : adultId;
  return [first.schoolId, otherId, ...first.childIds.toSorted()].join(",");
}

function saidBetween({ adultId, staffId }: Sides): Filter<"messageDeliveries"> {
  return {
    OR: [
      { message: { fromFamily: false, senderId: staffId ?? { isNull: true } }, personId: adultId },
      ...(staffId ? [{ message: { fromFamily: true, senderId: adultId }, personId: staffId }] : []),
    ],
  };
}

type Opened = Copy & Pick<MessageDelivery, "talkId">;

/** What the school's own rules began stays with the school, whoever of the office went on with it. */
async function beganBetween({
  db,
  opened,
}: {
  db: SchoolsDb;
  opened: Opened;
}): Promise<Filter<"messageDeliveries">> {
  const began = { message: { threadId: { isNull: true as const } } };

  const first = await db.query.messageDeliveries.findFirst({
    where: { ...began, talkId: opened.talkId },
    with: { message: true },
  });

  return { AND: [began, saidBetween(getSides(first ?? opened))] };
}

/**
 * The talks of the conversation a message is in, by the same rule as `toConversationKey`. Only for a reader who may
 * still hear about its children: whoever opened one message was asked about that one.
 */
export async function listTalkIds({
  db,
  opened,
  readerId,
}: {
  db: SchoolsDb;
  opened: Opened;
  readerId: string;
}): Promise<string[]> {
  const { childIds, talkId } = opened;
  const { adultId } = getSides(opened);

  const copies = await db.query.messageDeliveries.findMany({
    columns: { talkId: true },
    where: {
      AND: [
        adultId === readerId
          ? await beganBetween({ db, opened })
          : saidBetween({ adultId, staffId: readerId }),
      ],
      childIds: { arrayContained: [...childIds], arrayContains: [...childIds] },
    },
  });

  return [...new Set([talkId, ...copies.map((one) => one.talkId)])];
}
