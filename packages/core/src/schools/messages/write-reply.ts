import "server-only";
import { type MessageDelivery, type SchoolMessage } from "@zoonk/db";
import { listAlarmTeam } from "../absences/raise-alarm";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { liveRole } from "../roles/role-rules";
import { toJson } from "../work/to-json";
import { readLanguageOf } from "./read-message";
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

/** Without whoever doesn't work here anymore. Somebody who wrote from a town's office has no record in this school. */
async function keepStaff({
  db,
  now,
  personIds,
}: {
  db: SchoolsDb;
  now: Date;
  personIds: readonly string[];
}): Promise<string[]> {
  const left = await db.query.schoolPeople.findMany({
    columns: { id: true },
    where: { NOT: { roles: liveRole(now) }, id: { in: [...personIds] } },
  });

  const gone = new Set(left.map(({ id }) => id));
  return personIds.filter((id) => !gone.has(id));
}

/** Whom this family is talking with: whoever wrote to them, or whoever they wrote to. Nobody, once they left. */
export async function listOtherSide({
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
    return keepStaff({ db, now, personIds: copies.map(({ personId }) => personId) });
  }

  if (message.senderId) {
    return keepStaff({ db, now, personIds: [message.senderId] });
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
  const to = await listOtherSide({ db, message, now, school });

  if (to.length === 0) {
    return refuse("nobodyToTell");
  }

  const language = await readLanguageOf(db, { personId: adultId, school });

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
