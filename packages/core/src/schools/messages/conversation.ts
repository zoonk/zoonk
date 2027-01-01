import "server-only";
import { type Filter, type MessageDelivery, type SchoolMessage } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolReach } from "../access/reach";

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

/** Which of a message's children its reader at the school still has. A record joined to another goes by that one. */
export async function listTheirs({
  db,
  opened: { childIds, message },
  reach,
}: {
  db: SchoolsDb;
  opened: { childIds: string[]; message: Pick<SchoolMessage, "aboutId"> };
  reach: SchoolReach;
}): Promise<string[]> {
  const children = await db.query.schoolPeople.findMany({
    columns: { id: true, mergedIntoId: true },
    where: { id: { in: [...childIds, ...(message.aboutId ? [message.aboutId] : [])] } },
  });

  const theirs = await reach.schoolPeople.findMany({
    columns: { id: true },
    where: { id: { in: children.map(({ id, mergedIntoId }) => mergedIntoId ?? id) } },
  });

  return theirs.map(({ id }) => id);
}

/** The talks of the conversation a message is in, by the same rule as `toConversationKey`. */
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
