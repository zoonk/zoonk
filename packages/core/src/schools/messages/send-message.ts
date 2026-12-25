import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { finishSchoolWork } from "../due/school-due";
import { startSendingMessages } from "../due/start-due-work";
import { toJson } from "../work/to-json";
import { toDeliveryKind } from "./deliver-message";
import { readTries } from "./delivery-tries";
import { readClassmates } from "./find-recipients";
import { mustBeTheirs } from "./may-answer";
import { MAX_OPTION, MAX_WORDS, MOST_OPTIONS, type MessageAsks } from "./message-asks";
import { type MessageAudience } from "./message-audience";
import { PREPARE_WORK } from "./prepare-message";
import { pickLanguage } from "./read-message";
import { TAKE_BACK_MS, listFamilies, writeMessage } from "./write-message";
import { writeReply } from "./write-reply";

const asksSchema = z
  .union([
    z.strictObject({ kind: z.enum(["file", "signature", "yesNo"]) }),
    z.strictObject({
      kind: z.literal("choice"),
      options: z.array(z.string().trim().min(1).max(MAX_OPTION)).min(2).max(MOST_OPTIONS),
    }),
  ])
  .meta({ id: "MessageAsks" });

const written = {
  asks: asksSchema.nullable().default(null),
  words: z.string().trim().min(1).max(MAX_WORDS),
};

type Student = { name: string; personId: string };

/** Writes it to every adult who hears about these students, once each, however many of them are theirs. */
async function sendTo({
  asks,
  className,
  db,
  isAll,
  language,
  now,
  school,
  senderId,
  students,
  words,
}: {
  asks: MessageAsks | null;
  className: string | null;
  db: SchoolsDb;
  isAll: boolean;
  /** What the words are in, when it isn't the sender's own language. */
  language?: string;
  now: Date;
  school: SchoolFacts;
  senderId: string;
  students: readonly Student[];
  words: string;
}) {
  const { heard, recipients } = await listFamilies(
    db,
    students.map(({ personId }) => personId),
  );

  if (recipients.length === 0) {
    return refuse("nobodyToTell");
  }

  const [only, second] = students;

  const sender = foundRow(
    await db.query.schoolPeople.findFirst({
      where: { id: senderId },
      with: { contacts: { columns: { language: true } } },
    }),
  );

  const audience: MessageAudience = {
    childIds: isAll ? [] : students.map(({ personId }) => personId),
    className,
    count: students.length,
    isAll,
    withoutAdult: students.filter(({ personId }) => !heard.has(personId)).map(({ name }) => name),
  };

  const undoUntil = new Date(now.getTime() + TAKE_BACK_MS);

  const messageId = await writeMessage({
    db,
    dueAt: undoUntil,
    message: {
      aboutId: only && !second ? only.personId : null,
      asks,
      // A message about one child is a talk with that family.
      ...((second || isAll) && { audience: toJson(audience) }),
      language: language ?? pickLanguage({ contacts: sender.contacts, person: sender, school }),
      senderId,
      undoUntil,
      words,
    },
    recipients,
    school,
  });

  const [first] = await db.query.messageDeliveries.findMany({
    limit: 1,
    orderBy: { createdAt: "asc" },
    where: { messageId },
  });

  return {
    after: { asks: asks?.kind ?? null, count: students.length, to: className },
    before: null,
    output: {
      deliveryId: first?.id ?? "",
      messageId,
      people: recipients.length,
      withoutAdult: audience.withoutAdult,
    },
  };
}

const sentSchema = z.object({
  /** One copy, which opens what was sent. */
  deliveryId: z.string(),
  messageId: z.string(),
  people: z.int(),
  /** Students with nobody who hears about them. */
  withoutAdult: z.array(z.string()),
});

/** To the families of some of a class, of all of it, or of one student. */
export const sendMessage = defineSchoolChange({
  area: "messages",
  input: z.strictObject({
    ...written,
    classId: uuidSchema(),
    /** Null for the whole class. */
    personIds: z.array(uuidSchema()).min(1).nullable(),
  }),
  isOnPhone: true,
  name: "sendMessage",
  output: sentSchema,
  run: async ({ actor, db, now, school }, { asks, classId, personIds, words }) => {
    const { name: className } = foundRow(
      await db.query.schoolClasses.findFirst({ where: { id: classId } }),
    );

    const classmates = await readClassmates({ classId, db, now, school });

    const chosen = new Set(personIds ?? classmates.map(({ personId }) => personId));
    const students = classmates.filter(({ personId }) => chosen.has(personId));

    // Someone moved to another class since the list was drawn. Whom it goes to is what was seen, or nothing.
    if (students.length !== chosen.size) {
      return refuse("classChanged");
    }

    const isAll = students.length === classmates.length;
    const senderId = actor.personId;
    return sendTo({ asks, className, db, isAll, now, school, senderId, students, words });
  },
  starts: ({ now }) => startSendingMessages(new Date(now.getTime() + TAKE_BACK_MS)),
  target: ({ classId }) => ({ class: classId }),
});

/** To every family of the school, by whoever answers for all of it. */
export async function sendToEveryone({
  db,
  now,
  school,
  ...message
}: Pick<
  Parameters<typeof sendTo>[0],
  "asks" | "db" | "language" | "now" | "school" | "senderId" | "words"
>) {
  const people = await db.query.schoolPeople.findMany({
    where: { enrollments: { AND: [openOn({ now, schools: [school] })], kind: "main" } },
  });

  const students = people.map(({ calledName, givenName, id }) => ({
    name: calledName ?? givenName,
    personId: id,
  }));

  return sendTo({ ...message, className: null, db, isAll: true, now, school, students });
}

export const sendToSchool = defineSchoolChange({
  area: "messages",
  input: z.strictObject({ ...written, schoolId: uuidSchema() }),
  isOnPhone: true,
  name: "sendToSchool",
  output: sentSchema,
  run: ({ actor, db, now, school }, { asks, words }) =>
    sendToEveryone({ asks, db, now, school, senderId: actor.personId, words }),
  starts: ({ now }) => startSendingMessages(new Date(now.getTime() + TAKE_BACK_MS)),
  target: ({ schoolId }) => ({ school: schoolId }),
  timeout: 20_000,
});

/** Takes back a message its sender just wrote, while no copy has left and nobody has read one. */
export const takeBackMessage = defineSchoolChange({
  area: "messages",
  input: z.strictObject({ deliveryId: uuidSchema() }),
  isOnPhone: true,
  name: "takeBackMessage",
  output: z.object({}),
  run: async ({ actor, db }, { deliveryId }) => {
    const { messageId } = foundRow(
      await db.query.messageDeliveries.findFirst({ where: { id: deliveryId } }),
    );

    // Held before they're read, so nobody opens or answers one in between.
    await db.execute(sql`
      SELECT id FROM message_deliveries WHERE message_id = ${messageId}::uuid ORDER BY id FOR UPDATE`);

    const copies = await db.query.messageDeliveries.findMany({
      where: { messageId },
      with: { message: { columns: { isUrgent: true, senderId: true } } },
    });

    const isGone = copies.some(
      ({ answeredAt, openedAt, tries }) => answeredAt || openedAt || readTries(tries).length > 0,
    );

    if (isGone || copies[0]?.message.senderId !== actor.personId) {
      return refuse("alreadyGone");
    }

    for (const { id, message } of copies) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await finishSchoolWork(db, { kind: toDeliveryKind(message), rowId: id });
    }

    await finishSchoolWork(db, { kind: PREPARE_WORK, rowId: messageId });

    foundRow(
      await db
        .delete(tables.schoolMessages)
        .where(eq(tables.schoolMessages.id, messageId))
        .returning({ id: tables.schoolMessages.id }),
    );

    return { after: { takenBack: true }, before: null, output: {} };
  },
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});

/** More words in a talk, by either side, to the other alone. */
export const writeInTalk = defineSchoolChange({
  area: "messages",
  audiences: ["family", "staff"],
  input: z.strictObject({ deliveryId: uuidSchema(), words: written.words }),
  isOnPhone: true,
  name: "writeInTalk",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { deliveryId, words }) => {
    const delivery = foundRow(
      await db.query.messageDeliveries.findFirst({
        where: { id: deliveryId },
        with: { message: true },
      }),
    );

    const { childIds, message, personId, talkId } = delivery;
    const adultId = message.fromFamily ? message.senderId : personId;

    if (!message.senderId || !adultId) {
      return refuse("nobodyToTell");
    }

    if (adultId === actor.personId) {
      await mustBeTheirs({ adultId, childIds, db, now, school });
      await writeReply({ adultId, db, delivery, now, school, voice: null, words });
      return { after: { written: true }, before: null, output: {} };
    }

    const { recipients } = await listFamilies(db, childIds);
    const family = recipients.find((one) => one.personId === adultId);

    if (!family) {
      return refuse("nobodyToTell");
    }

    const me = foundRow(
      await db.query.schoolPeople.findFirst({
        where: { id: actor.personId },
        with: { contacts: { columns: { language: true } } },
      }),
    );

    await writeMessage({
      db,
      dueAt: now,
      message: {
        aboutId: message.aboutId ?? childIds[0] ?? null,
        asks: null,
        language: pickLanguage({ contacts: me.contacts, person: me, school }),
        senderId: actor.personId,
        threadId: message.threadId ?? message.id,
        words,
      },
      recipients: [{ ...family, talkId }],
      school,
    });

    return { after: { written: true }, before: null, output: {} };
  },
  starts: () => startSendingMessages(),
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});
