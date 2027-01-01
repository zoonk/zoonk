import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getFirstName, getFullName, getInitials, mapFirstNames } from "../day/shown-name";
import { getClassNameNow, withClassesNow } from "../people/class-now";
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
import { listPapers } from "./message-files";
import { getPastDay, pickLanguage, readLanguageOf } from "./read-message";

const answerSchema = z
  .object({
    choice: z.string().nullable(),
    /** False for a paper about a child's health, which a teacher only hears of, and for the family that sent it. */
    mayOpenPapers: z.boolean(),
    /** The photos and papers they sent, in the order they came, each by the name that opens it. */
    papers: z.array(z.string()),
  })
  .meta({ id: "FamilyAnswer" });

function toAnswer(
  answer: MessageAnswer | null,
  mayOpenPapers = true,
): z.output<typeof answerSchema> | null {
  return answer && { choice: answer.choice, mayOpenPapers, papers: listPapers(answer) };
}

const deliveryStates = z
  .enum(["sending", "sent", "stopped", "unreached", "waiting"])
  .meta({ id: "DeliveryState" });

const said = z.object({
  answer: answerSchema.nullable(),
  /** When the family answered it, on the school's clock like `at`. */
  answeredAt: z.iso.datetime().nullable(),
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
  with: {
    message: { with: { absence: { columns: { day: true } }, sender: true } },
    person: { with: { contacts: { columns: { language: true } } } },
  },
} as const;

async function readTalk(db: SchoolsDb, deliveryId: string) {
  const first = foundRow(
    await db.query.messageDeliveries.findFirst({ ...include, where: { id: deliveryId } }),
  );

  const { message, personId, talkId } = first;

  const adultId = message.fromFamily ? (message.senderId ?? "") : personId;

  const rows = await db.query.messageDeliveries.findMany({
    ...include,
    orderBy: { message: { createdAt: "asc" } },
    where: { talkId },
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
  isOnPhone: true,
  name: "seeThread",
  output: z.object({
    /** False for what the school's own rules said, which nobody writes back on, and once a family's child left. */
    canWrite: z.boolean(),
    /** What each child it's about is called, with a person's page for the staff. */
    children: z.array(z.object({ id: z.string(), name: z.string() })),
    /** The one class they're all in. */
    className: z.string().nullable(),
    id: z.string(),
    /** Whoever reads it is the child's adult here, and not somebody who works at the school. */
    isFamily: z.boolean(),
    messages: z.array(said),
    other: z
      .object({
        id: z.string(),
        initials: z.string(),
        name: z.string(),
        /** Who they are to the first child it's about. Null for whoever isn't their family. */
        relation: z.string().nullable(),
      })
      .nullable(),
    schoolId: z.string(),
    timeZone: z.string(),
  }),
  run: async ({ actor, db, may, now, school }, { deliveryId }) => {
    const { adultId, first, rows: all } = await readTalk(db, deliveryId);
    const isFamily = actor.personId === adultId;
    const theirs = isFamily ? await keepTheirs(db, { adultId, rows: all }) : null;
    const rows = theirs?.rows ?? all;
    const childIds = first.childIds.filter((id) => !theirs || theirs.heard.has(id));

    const reader = await readLanguageOf(db, { personId: actor.personId, school });

    const children = await db.query.schoolPeople.findMany({
      where: { id: { in: [...childIds] } },
      with: withClassesNow({ now, school }),
    });

    const names = children.map((child) => getFirstName(child));
    const classNames = new Set(children.map((child) => getClassNameNow(child, { now, school })));

    const [className = null] = classNames;
    const adult = rows.find(({ message }) => message.senderId === adultId)?.message.sender;

    const staff = rows
      .map(({ message, person }) => (message.fromFamily ? person : message.sender))
      .find((person) => person !== null);

    const other = isFamily
      ? staff
      : (adult ?? rows.find(({ personId }) => personId === adultId)?.person);

    const [firstChild] = children;

    const guardian =
      other && firstChild
        ? await db.query.guardians.findFirst({
            columns: { relation: true },
            where: { adultId: other.id, childId: firstChild.id },
          })
        : null;

    return {
      canWrite:
        first.message.senderId !== null &&
        (!isFamily || (await isStillHere({ childIds, db, now, school }))),
      children: children.map((child) => ({ id: child.id, name: getFirstName(child) })),
      className: classNames.size === 1 ? className : null,
      id: deliveryId,
      isFamily,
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
            !isFamily && (message.absenceId === null || mayOpenSickNotes(may)),
          ),
          answeredAt: row.answeredAt?.toISOString() ?? null,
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
      other: other
        ? {
            id: other.id,
            initials: getInitials(other),
            name: getFullName(other),
            relation: guardian?.relation ?? null,
          }
        : null,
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
  /** Whose families these are, as the class shows them. */
  students: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** A message to many: how many it reached, and what each family said. */
export const seeSentMessage = defineSchoolRead({
  area: "messages",
  input: z.strictObject({ deliveryId: uuidSchema() }),
  isOnPhone: true,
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
    const { message } = foundRow(
      await db.query.messageDeliveries.findFirst({
        where: { id: deliveryId },
        with: {
          message: {
            with: {
              deliveries: {
                with: { person: { with: { contacts: { columns: { language: true } } } } },
              },
              replies: { columns: { senderId: true } },
            },
          },
        },
      }),
    );

    const children = await db.query.schoolPeople.findMany({
      where: { id: { in: message.deliveries.flatMap(({ childIds }) => childIds) } },
    });

    const names = mapFirstNames(children);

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
        students: children
          .filter((child) => childIds.includes(child.id))
          .map((child) => ({ id: child.id, name: getFullName(child) })),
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
