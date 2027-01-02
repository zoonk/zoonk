import "server-only";
import { type Absence, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type StoryStep, readCase, readStory } from "../absences/absence-story";
import { findCalls } from "../absences/plan-alarm";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { getFullName } from "../day/shown-name";
import { findPlace } from "../places/find-place";
import { readName } from "../places/read-name";
import { answerChoiceSchema } from "./answer-choice";
import { type FamilyWords, getFamilyWords } from "./family-words/family-words";
import { isStillHere, listHeard } from "./may-answer";
import { type MessageAsks, readAnswer, readAsks, showsMarks } from "./message-asks";
import { listPapers } from "./message-files";
import { getPastDay, pickLanguage, readMessageFor } from "./read-message";

const seenMessageSchema = z.object({
  /** What they said already. */
  answer: z
    .object({
      choice: z.string().nullable(),
      /** The names of what they sent with it. */
      papers: z.array(z.string()),
      words: z.string().nullable(),
    })
    .nullable(),
  /** Who at school said they're calling them. Null while nobody did, so nobody waits for a call that isn't coming. */
  calledBy: z.string().nullable(),
  choices: z.array(answerChoiceSchema),
  id: z.string(),
  kind: z.enum([
    "absence",
    "arrived",
    "choice",
    "file",
    "meeting",
    "readingAloud",
    "report",
    "signature",
    "tells",
    "year",
    "yesNo",
  ]),
  /** The reader's. `writtenIn` is what the words are in, when nobody could translate them. */
  language: z.string(),
  lines: z.array(z.object({ subject: z.string(), subjectKey: z.string(), words: z.string() })),
  /** False once the child left: it can be read, and nothing in it answered. */
  mayAnswer: z.boolean(),
  /** The sender's own words, when these are a translation. */
  original: z.object({ language: z.string(), words: z.string() }).nullable(),
  /** Our own words around it, in their language, which may be one the app doesn't speak. */
  ours: z.object({
    allChildren: z.string(),
    calling: z.string(),
    open: z.string(),
    /** The button that sends photos and files with their answer. Null where the school asks for none. */
    sendPaper: z.string().nullable(),
    sent: z.string(),
    stop: z.string(),
    thanks: z.string(),
    waitForCall: z.string(),
    write: z.string(),
    yourChild: z.string(),
  }),
  /** Whose report or year it is, for the page that shows all of it. */
  reportOf: z.string().nullable(),
  school: z.object({
    color: z.string().nullable(),
    crestUrl: z.string().nullable(),
    name: z.string(),
  }),
  schoolId: z.string(),
  /** Who wrote it. Null for the school itself. */
  sender: z.string().nullable(),
  /** What keeps the color of their face the same everywhere. */
  senderId: z.string().nullable(),
  sentAt: z.iso.datetime(),
  /** `asked` until somebody says something, then what became of it. Only for a question about an absence. */
  state: z.enum(["alarm", "asked", "closed", "explained", "toRead"]).nullable(),
  timeZone: z.string(),
  title: z.string(),
  words: z.string(),
  writtenIn: z.string(),
});
export type SeenMessage = z.output<typeof seenMessageSchema>;

/** Whoever is calling this adult. A call to another one isn't a call they should wait for. */
async function nameCaller({
  adultId,
  db,
  now,
  story,
}: {
  adultId: string;
  db: SchoolsDb;
  now: Date;
  story: readonly StoryStep[];
}): Promise<string | null> {
  const id = findCalls({ now, story }).find((call) => call.adultId === adultId)?.personId;
  const person = id ? await db.query.schoolPeople.findFirst({ where: { id } }) : null;
  return person ? getFullName(person) : null;
}

/** Ava's arrival that was taken back is no longer one, and a question is over once a class has her. */
function toNow({
  absence,
  asks,
}: {
  absence: Absence | null;
  asks: MessageAsks | null;
}): MessageAsks | null {
  if (!absence) {
    return asks;
  }

  const { isForgotten, isSeen } = readCase(absence);

  if (isForgotten || isSeen === (asks?.kind === "arrived")) {
    return asks;
  }

  return isSeen ? { kind: "arrived" } : { kind: "absence", news: "again" };
}

/** Said ahead or said after, the school knows. */
function toState(absence: Absence | null, asks: MessageAsks | null) {
  if (!absence || asks?.kind !== "absence") {
    return null;
  }

  return absence.state === "announced" ? ("explained" as const) : absence.state;
}

/** Papers go back where the school asked for one, and from a family who said their child is sick. */
function nameSendPaper({
  answer,
  asks,
  words,
}: {
  answer: ReturnType<typeof readAnswer>;
  asks: MessageAsks | null;
  words: FamilyWords;
}): string | null {
  const isAsked = asks?.kind === "file";

  if (!isAsked && !(asks?.kind === "absence" && answer?.choice === "sick")) {
    return null;
  }

  if (answer && listPapers(answer).length > 0) {
    return words.sendAnother;
  }

  return isAsked ? words.sendPaper : words.sendNote;
}

/** One message as its person reads it. Opening its page only reads: a phone's preview opens it too. */
export const seeMessage = defineSchoolRead({
  area: "messages",
  audiences: ["family"],
  input: z.strictObject({ deliveryId: uuidSchema() }),
  isOnPhone: true,
  name: "seeMessage",
  output: seenMessageSchema,
  run: async ({ actor, db, now, school }, { deliveryId }) => {
    const {
      answer: stored,
      childIds,
      message,
      person,
    } = foundRow(
      await db.query.messageDeliveries.findFirst({
        where: { id: deliveryId },
        with: {
          message: { with: { absence: true } },
          person: { with: { contacts: { orderBy: { createdAt: "asc" } } } },
        },
      }),
    );

    // The runner checked they may hear about one of them. A copy for two names only that one.
    const hasMarks = showsMarks(message.asks);
    const allowed = await listHeard(db, { adultId: actor.personId, childIds, hasMarks });

    const language = pickLanguage({ contacts: person.contacts, person, school });

    const { absence } = message;
    // Whatever it said when it left, its page says what's so now.
    const asks = toNow({ absence, asks: readAsks(message.asks) });

    const composed = await readMessageFor({
      childIds: allowed,
      db,
      language,
      message: { ...message, asks },
      past: getPastDay({ absence, now, timeZone: school.timeZone }),
    });

    const sender = message.senderId
      ? await db.query.schoolPeople.findFirst({ where: { id: message.senderId } })
      : null;

    const answer = readAnswer(stored);
    const state = toState(absence, asks);
    const { languages } = findPlace({ changes: school.settings.place, code: school.place });

    const ourWords = getFamilyWords(language);

    const { allChildren, calling, open, sent, stop, thanks, waitForCall, write, yourChild } =
      ourWords;

    // A report has nothing of its own around what the teachers wrote.
    const written = [message.words, ...composed.lines.map(({ original }) => original)]
      .filter(Boolean)
      .join("\n\n");

    const isTranslated = composed.language !== message.language && message.absenceId === null;

    return {
      answer: answer && {
        choice: answer.choice,
        papers: listPapers(answer),
        words: answer.words ? unseal(answer.words) : null,
      },
      calledBy:
        state === "alarm"
          ? await nameCaller({
              adultId: person.id,
              db,
              now,
              story: readStory(absence?.story ?? []),
            })
          : null,
      choices: composed.choices,
      id: deliveryId,
      kind: asks?.kind ?? ("tells" as const),
      language,
      lines: composed.lines.map(({ name, subjectKey, words }) => ({
        subject: readName({ language, languages, name }),
        subjectKey,
        words,
      })),
      mayAnswer: await isStillHere({ childIds: allowed, db, now, school }),
      original: isTranslated && written ? { language: message.language, words: written } : null,
      ours: {
        allChildren,
        calling,
        open,
        sendPaper: nameSendPaper({ answer, asks, words: ourWords }),
        sent,
        stop,
        thanks,
        waitForCall,
        write,
        yourChild,
      },
      reportOf: hasMarks ? message.aboutId : null,
      school: { color: school.color, crestUrl: school.crestUrl, name: school.name },
      schoolId: school.id,
      sender: sender ? getFullName(sender) : null,
      senderId: sender?.id ?? null,
      sentAt: message.createdAt.toISOString(),
      state,
      timeZone: school.timeZone,
      title: composed.title,
      words: composed.words,
      writtenIn: composed.language,
    };
  },
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});
