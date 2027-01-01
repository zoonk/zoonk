import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolReach } from "../access/reach";
import { getFirstName, getFullName, getInitials } from "../day/shown-name";
import { getClassNameNow, withClassesNow } from "../people/class-now";
import { answerChoiceSchema } from "./answer-choice";
import { composeMessage } from "./compose-message";
import { getSides, listTalkIds, listTheirs } from "./conversation";
import { answerSchema, deliveryStates, toAnswer } from "./family-answer";
import { isStillHere, listHeard, mayOpenSickNotes } from "./may-answer";
import { readAnswer, readAsks, readTranslations, showsMarks } from "./message-asks";
import { getPastDay, readLanguageOf } from "./read-message";
import { listOtherSide } from "./write-reply";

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

/** As far back as somebody scrolls. */
const MOST_SAID = 200;

/**
 * The message that was opened, and all that the two it's between said about the same children. Whoever opened it was
 * asked about that message alone. So the staff get what's about a child they still have, and a letter to many stays its
 * sender's after that, with what they picked and nothing they wrote.
 */
async function readConversation({
  db,
  deliveryId,
  now,
  reach,
  readerId,
}: {
  db: SchoolsDb;
  deliveryId: string;
  now: Date;
  reach: SchoolReach;
  readerId: string;
}) {
  const opened = foundRow(
    await db.query.messageDeliveries.findFirst({ ...include, where: { id: deliveryId } }),
  );

  const { adultId } = getSides(opened);
  // A family is asked about each message, by `keepTheirs`.
  const theirs = adultId === readerId ? null : await listTheirs({ db, opened, reach });

  const rows = await db.query.messageDeliveries.findMany({
    ...include,
    limit: MOST_SAID,
    orderBy: { message: { createdAt: "desc" } },
    where: {
      message: {
        AND: [
          // What its sender may still take back is nobody else's yet.
          {
            OR: [
              { undoUntil: { isNull: true } },
              { undoUntil: { lte: now } },
              { senderId: readerId },
            ],
          },
          ...(theirs
            ? [{ OR: [{ aboutId: { isNull: true as const } }, { aboutId: { in: theirs } }] }]
            : []),
        ],
      },
      talkId: { in: await listTalkIds({ db, opened, readerId }) },
    },
  });

  return {
    adultId,
    opened,
    // What went to the whole office is one thing said, whoever of them reads it.
    rows: [...new Map(rows.toReversed().map((row) => [row.message.id, row])).values()],
  };
}

type Copy = Awaited<ReturnType<typeof readConversation>>["rows"][number];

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

/** All that a family and one of the staff said about a child, each side in its own language. */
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
  run: async ({ actor, db, may, now, reach, school }, { deliveryId }) => {
    const {
      adultId,
      opened,
      rows: all,
    } = await readConversation({ db, deliveryId, now, reach, readerId: actor.personId });

    const isFamily = actor.personId === adultId;
    const theirs = isFamily ? await keepTheirs(db, { adultId, rows: all }) : null;
    const rows = theirs?.rows ?? all;
    const childIds = opened.childIds.filter((id) => !theirs || theirs.heard.has(id));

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
        opened.message.senderId !== null &&
        (!isFamily ||
          ((await isStillHere({ childIds, db, now, school })) &&
            (await listOtherSide({ db, message: opened.message, now, school })).length > 0)),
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
