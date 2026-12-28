import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type JsonObject } from "@zoonk/utils/json";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { ROWS_A_WRITE } from "../due/rows-a-write";
import { oweSchoolWork, oweSchoolWorks } from "../due/school-due";
import { toJson } from "../work/to-json";
import { toDeliveryKind } from "./deliver-message";
import { type MessageAsks, listOptions } from "./message-asks";
import { pickLanguage } from "./read-message";

/** How long whoever wrote it can take it back. */
export const TAKE_BACK_MS = 10 * MS_PER_SECOND;

export type Recipient = {
  /** The children they get it for, by the ids this adult reaches them with. */
  childIds: string[];
  personId: string;
  /** The talk it goes on. Without one, their copy starts a talk of its own. */
  talkId?: string;
};

type NewMessage = {
  aboutId: string | null;
  absenceId?: string;
  asks: MessageAsks | null;
  audience?: JsonObject;
  fromFamily?: boolean;
  isUrgent?: boolean;
  language: string;
  /** Null when the school's own rules wrote it. */
  senderId: string | null;
  threadId?: string | null;
  /** Nobody but its sender sees it before then. */
  undoUntil?: Date;
  /** Recordings by language. */
  voice?: JsonObject;
  words: string;
};

/**
 * Everyone who hears about these children now, once each, with which of them it's for. `heard` is each child with
 * somebody, and who. A record joined to a child's keeps its own adults, so those are asked for too.
 */
export async function listFamilies(
  db: SchoolsDb,
  children: readonly string[],
  /** For marks, only the adults who may also see the child. */
  { whoSee = false }: { whoSee?: boolean } = {},
): Promise<{ heard: ReadonlyMap<string, string[]>; recipients: Recipient[] }> {
  const ids = [...children];
  const joined = await db.query.schoolPeople.findMany({ where: { mergedIntoId: { in: ids } } });
  const nowIs = new Map(joined.map(({ id, mergedIntoId }) => [id, mergedIntoId]));

  const guardians = await db.query.guardians.findMany({
    orderBy: { createdAt: "asc" },
    where: {
      childId: { in: [...ids, ...nowIs.keys()] },
      getsMessages: true,
      ...(whoSee && { maySee: true }),
    },
  });

  return {
    heard: new Map(
      [...Map.groupBy(guardians, ({ childId }) => nowIs.get(childId) ?? childId)].map(
        ([childId, own]) => [childId, [...new Set(own.map(({ adultId }) => adultId))]],
      ),
    ),
    recipients: [...Map.groupBy(guardians, ({ adultId }) => adultId)].map(([personId, own]) => ({
      childIds: own.map(({ childId }) => childId),
      personId,
    })),
  };
}

/** Words that are ours already are in every family's language, and a report's or a meeting's note may be empty. */
function needsNoTranslation({ asks, words }: Pick<NewMessage, "asks" | "words">): boolean {
  return (
    asks?.kind === "absence" ||
    asks?.kind === "readingAloud" ||
    (words.trim() === "" && listOptions(asks).length === 0)
  );
}

/** Whether someone it goes to reads another language, so it's put in theirs before it goes. */
async function isForOtherLanguages({
  db,
  language,
  recipients,
  school,
}: {
  db: SchoolsDb;
  language: string;
  recipients: readonly Recipient[];
  school: SchoolFacts;
}): Promise<boolean> {
  const people = await db.query.schoolPeople.findMany({
    columns: { languages: true },
    where: { id: { in: recipients.map(({ personId }) => personId) } },
    with: { contacts: { columns: { language: true } } },
  });

  return people.some(
    (person) => pickLanguage({ contacts: person.contacts, person, school }) !== language,
  );
}

/**
 * Writes a message with one copy for each person, and what it takes to get it to them, in the transaction of
 * whatever needs it said.
 */
export async function writeMessage({
  db,
  dueAt,
  isToStaff = false,
  message,
  recipients,
  school,
}: {
  db: SchoolsDb;
  dueAt: Date;
  /** A family's words wait on the staff's page, and nothing is sent to anybody's phone. */
  isToStaff?: boolean;
  message: NewMessage;
  recipients: readonly Recipient[];
  school: SchoolFacts;
}): Promise<string> {
  const { id: messageId } = foundRow(
    await db
      .insert(tables.schoolMessages)
      .values({ ...message, asks: message.asks ? toJson(message.asks) : undefined })
      .returning({ id: tables.schoolMessages.id }),
  );

  const copies = recipients.map((recipient) => ({
    ...recipient,
    messageId,
    ...(isToStaff && { state: "sent" as const }),
  }));

  const deliveryIds: string[] = [];

  for (const some of chunk(copies, ROWS_A_WRITE)) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const saved = await db
      .insert(tables.messageDeliveries)
      .values(some)
      .returning({ id: tables.messageDeliveries.id });

    deliveryIds.push(...saved.map(({ id }) => id));
  }

  const { language } = message;

  const isTranslated =
    !needsNoTranslation(message) &&
    (await isForOtherLanguages({ db, language, recipients, school }));

  if (isTranslated) {
    await oweSchoolWork(db, { dueAt, kind: "prepareMessage", rowId: messageId });
  } else if (!isToStaff) {
    await oweSchoolWorks(db, { dueAt, kind: toDeliveryKind(message), rowIds: deliveryIds });
  }

  return messageId;
}
