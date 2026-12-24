import "server-only";
import { type MessageDeliveryInclude } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { unseal } from "../access/seal";
import { getFullName, getInitials } from "../day/shown-name";
import { answerChoiceSchema } from "./answer-choice";
import { composeMessage } from "./compose-message";
import { isStillHere, listHeard, mayOpenSickNotes } from "./may-answer";
import {
  type MessageAnswer,
  readAnswer,
  readAsks,
  readTranslations,
  showsMarks,
} from "./message-asks";
import { audienceSchema, readAudience } from "./message-audience";
import { getPastDay, pickLanguage } from "./read-message";

const answerSchema = z
  .object({
    choice: z.string().nullable(),
    /** The paper or the recording they sent, each opened by its own route. */
    hasFile: z.boolean(),
    hasVoice: z.boolean(),
    /** False for a paper about a child's health, which a teacher only hears of. */
    mayOpenFile: z.boolean(),
    words: z.string().nullable(),
  })
  .meta({ id: "FamilyAnswer" });

function toAnswer(
  answer: MessageAnswer | null,
  mayOpenFile = true,
): z.output<typeof answerSchema> | null {
  return (
    answer && {
      choice: answer.choice,
      hasFile: answer.file !== null,
      hasVoice: answer.voice !== null,
      mayOpenFile,
      words: answer.words ? unseal(answer.words) : null,
    }
  );
}

const deliveryStates = z
  .enum(["sending", "sent", "stopped", "unreached", "waiting"])
  .meta({ id: "DeliveryState" });

const said = z.object({
  answer: answerSchema.nullable(),
  at: z.iso.datetime(),
  choices: z.array(answerChoiceSchema),
  /** This reader's own copy or the one they sent. */
  deliveryId: z.string(),
  hasVoice: z.boolean(),
  id: z.string(),
  isMine: z.boolean(),
  isOpened: z.boolean(),
  kind: z.string(),
  /** What the words shown are in. */
  language: z.string(),
  /** As they were written, when what's shown is a translation. */
  original: z.object({ language: z.string(), words: z.string() }).nullable(),
  state: deliveryStates,
  title: z.string(),
  words: z.string(),
});
export type SaidMessage = z.output<typeof said>;

const include = {
  message: { include: { absence: { select: { day: true } }, sender: true } },
  person: { include: { contacts: { select: { language: true } } } },
} satisfies MessageDeliveryInclude;

async function readTalk(db: SchoolsDb, deliveryId: string) {
  const first = await db.messageDelivery.findUniqueOrThrow({ include, where: { id: deliveryId } });
  const { message } = first;
  const adultId = message.fromFamily ? (message.senderId ?? "") : first.personId;
  const rootId = message.threadId ?? message.id;

  const rows = await db.messageDelivery.findMany({
    include,
    orderBy: { message: { createdAt: "asc" } },
    where: {
      OR: [
        // The first may have gone to a whole class, and only this family's side of it is theirs.
        { OR: [{ personId: adultId }, { message: { senderId: adultId } }], messageId: rootId },
        { message: { threadId: rootId }, personId: adultId },
        { message: { senderId: adultId, threadId: rootId } },
      ],
    },
  });

  // What went to the whole office is one thing said, whoever of them reads it.
  return { adultId, first, rows: [...new Map(rows.map((row) => [row.message.id, row])).values()] };
}

type Copy = Awaited<ReturnType<typeof readTalk>>["rows"][number];

/** What an adult may still read of a talk, since one of its messages may be about another child or their marks. */
async function keepTheirs(db: SchoolsDb, { adultId, rows }: { adultId: string; rows: Copy[] }) {
  const childIds = rows.flatMap((row) => row.childIds);
  const heard = new Set(await listHeard(db, { adultId, childIds }));
  const seen = new Set(await listHeard(db, { adultId, childIds, hasMarks: true }));

  return {
    heard,
    rows: rows.filter((row) => {
      const allowed = showsMarks(row.message.asks) ? seen : heard;
      return row.childIds.some((id) => allowed.has(id));
    }),
  };
}

/** One talk between a family and one of the staff, each side in its own language. */
export const seeThread = defineSchoolRead({
  area: "messages",
  audiences: ["family", "staff"],
  input: z.strictObject({ deliveryId: uuidSchema() }),
  name: "seeThread",
  output: z.object({
    /** False for what the school's own rules said, which nobody writes back on, and once a family's child left. */
    canWrite: z.boolean(),
    /** What each child it's about is called, with a person's page for the staff. */
    children: z.array(z.object({ id: z.string(), name: z.string() })),
    className: z.string().nullable(),
    id: z.string(),
    messages: z.array(said),
    other: z.object({ initials: z.string(), name: z.string() }).nullable(),
    schoolId: z.string(),
    timeZone: z.string(),
  }),
  run: async ({ actor, db, may, now, school }, { deliveryId }) => {
    const { adultId, first, rows: all } = await readTalk(db, deliveryId);
    const isFamily = actor.personId === adultId;
    const theirs = isFamily ? await keepTheirs(db, { adultId, rows: all }) : null;
    const rows = theirs?.rows ?? all;
    const childIds = first.childIds.filter((id) => !theirs || theirs.heard.has(id));

    const me = await db.schoolPerson.findUniqueOrThrow({
      include: { contacts: { select: { language: true } } },
      where: { id: actor.personId },
    });

    const reader = pickLanguage({ contacts: me.contacts, person: me, school });

    const children = await db.schoolPerson.findMany({
      include: {
        enrollments: {
          include: { schoolClass: { select: { name: true } } },
          where: { AND: openOn({ now, schools: [school] }), kind: "main" },
        },
      },
      where: { id: { in: childIds } },
    });

    const names = children.map(({ calledName, givenName }) => calledName ?? givenName);
    const adult = rows.find(({ message }) => message.senderId === adultId)?.message.sender;

    const staff = rows
      .map(({ message, person }) => (message.fromFamily ? person : message.sender))
      .find((person) => person !== null);

    const other = isFamily
      ? staff
      : (adult ?? rows.find(({ personId }) => personId === adultId)?.person);

    return {
      canWrite:
        first.message.senderId !== null &&
        (!isFamily || (await isStillHere({ childIds, db, now, school }))),
      children: children.map(({ calledName, givenName, id }) => ({
        id,
        name: calledName ?? givenName,
      })),
      className: children[0]?.enrollments[0]?.schoolClass.name ?? null,
      id: deliveryId,
      messages: rows.map((row) => {
        const { message } = row;
        const isMine = message.fromFamily === isFamily && message.senderId !== null;
        const asks = readAsks(message.asks);

        const composed = composeMessage({
          asks,
          children: names,
          language: isMine ? message.language : reader,
          original: { language: message.language, words: message.words },
          past: getPastDay({ absence: message.absence, now, timeZone: school.timeZone }),
          teacher: message.sender ? getFullName(message.sender) : "",
          translations: readTranslations(message.translations),
        });

        const isTranslated = composed.words !== message.words && message.words !== "";

        return {
          answer: toAnswer(
            readAnswer(row.answer),
            message.absenceId === null || mayOpenSickNotes(may),
          ),
          at: message.createdAt.toISOString(),
          choices: composed.choices,
          deliveryId: row.id,
          hasVoice: hasRecording(message.voice),
          id: message.id,
          isMine,
          isOpened: row.openedAt !== null,
          kind: asks?.kind ?? "tells",
          language: composed.language,
          original:
            isTranslated && asks?.kind !== "absence"
              ? { language: message.language, words: message.words }
              : null,
          state: row.state,
          title: composed.title,
          words: composed.words,
        };
      }),
      other: other ? { initials: getInitials(other), name: getFullName(other) } : null,
      schoolId: school.id,
      timeZone: school.timeZone,
    };
  },
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});

/** Recordings by language, and none is an empty object. */
function hasRecording(voice: unknown): boolean {
  return typeof voice === "object" && voice !== null && Object.keys(voice).length > 0;
}

const reachedSchema = z.object({
  answer: answerSchema.nullable(),
  children: z.array(z.string()),
  deliveryId: z.string(),
  /** They wrote back, and the talk with them opens from here. */
  hasWritten: z.boolean(),
  initials: z.string(),
  isOpened: z.boolean(),
  name: z.string(),
  state: deliveryStates,
});

/** A message to many: how many it reached, and what each family said. */
export const seeSentMessage = defineSchoolRead({
  area: "messages",
  input: z.strictObject({ deliveryId: uuidSchema() }),
  name: "seeSentMessage",
  output: z.object({
    at: z.iso.datetime(),
    audience: audienceSchema.nullable(),
    choices: z.array(answerChoiceSchema),
    families: z.array(reachedSchema),
    kind: z.string(),
    /** Every language it went out in. */
    languages: z.array(z.string()),
    schoolId: z.string(),
    /** Students with nobody who may hear about them. */
    withoutAdult: z.array(z.string()),
    words: z.string(),
  }),
  run: async ({ db, school }, { deliveryId }) => {
    const { message } = await db.messageDelivery.findUniqueOrThrow({
      include: {
        message: {
          include: {
            deliveries: {
              include: { person: { include: { contacts: { select: { language: true } } } } },
            },
            replies: { select: { senderId: true } },
          },
        },
      },
      where: { id: deliveryId },
    });

    const children = await db.schoolPerson.findMany({
      where: { id: { in: message.deliveries.flatMap(({ childIds }) => childIds) } },
    });

    const names = new Map(
      children.map(({ calledName, givenName, id }) => [id, calledName ?? givenName]),
    );

    const wrote = new Set(message.replies.map(({ senderId }) => senderId));
    const asks = readAsks(message.asks);
    const audience = readAudience(message.audience);

    const { choices } = composeMessage({
      asks,
      children: [],
      language: message.language,
      original: message,
      teacher: "",
      translations: {},
    });

    return {
      at: message.createdAt.toISOString(),
      audience,
      choices,
      families: message.deliveries.map(({ answer, childIds, id, openedAt, person, state }) => ({
        answer: toAnswer(readAnswer(answer)),
        children: childIds.flatMap((childId) => names.get(childId) ?? []),
        deliveryId: id,
        hasWritten: wrote.has(person.id),
        initials: getInitials(person),
        isOpened: openedAt !== null,
        name: getFullName(person),
        state,
      })),
      kind: asks?.kind ?? "tells",
      languages: [
        ...new Set(
          message.deliveries.map(({ person }) =>
            pickLanguage({ contacts: person.contacts, person, school }),
          ),
        ),
      ],
      schoolId: school.id,
      withoutAdult: audience?.withoutAdult ?? [],
      words: message.words,
    };
  },
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});
