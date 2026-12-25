import "server-only";
import { type MessageDelivery, type SchoolMessage, foundRow } from "@zoonk/db";
import { listAlarmTeam } from "../absences/raise-alarm";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { toJson } from "../work/to-json";
import { pickLanguage } from "./read-message";
import { writeMessage } from "./write-message";

/** The voice a message came with, in the language it was spoken in. */
function toVoice(language: string, pathname: string | null) {
  return pathname ? toJson({ [language]: pathname }) : undefined;
}

/** The record a child's staff find them by, when this copy went out with an older one that was joined to it. */
async function findChild(db: SchoolsDb, childIds: readonly string[]): Promise<string | null> {
  const [id] = childIds;
  const child = id ? await db.query.schoolPeople.findFirst({ where: { id } }) : null;
  return child?.mergedIntoId ?? child?.id ?? null;
}

/** Whom this family is talking with: whoever wrote to them, or whoever they wrote to. */
async function listOtherSide({
  db,
  message,
  now,
  school,
}: {
  db: SchoolsDb;
  message: SchoolMessage;
  now: Date;
  school: SchoolFacts;
}): Promise<string[]> {
  if (message.fromFamily) {
    const copies = await db.query.messageDeliveries.findMany({ where: { messageId: message.id } });
    return copies.map(({ personId }) => personId);
  }

  if (message.senderId) {
    return [message.senderId];
  }

  // What the school's own rules sent is answered to the office.
  const { away, first, others } = await listAlarmTeam({ db, now, school });
  // Where nobody of the office has signed in yet, it waits for when they do.
  const office = [first, others, away].find((people) => people.length > 0) ?? [];
  return office.map(({ id }) => id);
}

/** A family's words, which go to the other side of that talk and to nobody else. */
export async function writeReply({
  adultId,
  db,
  delivery: { childIds, message, talkId },
  now,
  school,
  voice,
  words,
}: {
  adultId: string;
  db: SchoolsDb;
  delivery: MessageDelivery & { message: SchoolMessage };
  now: Date;
  school: SchoolFacts;
  voice: string | null;
  words: string;
}): Promise<void> {
  const person = foundRow(
    await db.query.schoolPeople.findFirst({ where: { id: adultId }, with: { contacts: true } }),
  );

  const to = await listOtherSide({ db, message, now, school });
  const language = pickLanguage({ contacts: person.contacts, person, school });

  await writeMessage({
    db,
    dueAt: now,
    isToStaff: true,
    message: {
      aboutId: message.aboutId ?? (await findChild(db, childIds)),
      asks: null,
      fromFamily: true,
      language,
      senderId: adultId,
      threadId: message.threadId ?? message.id,
      voice: toVoice(language, voice),
      words,
    },
    recipients: to.map((personId) => ({ childIds, personId, talkId })),
    school,
  });
}
