import "server-only";
import { type Absence, eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readCase } from "../absences/absence-story";
import { answerAbsence } from "../absences/settle-absence";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { seal } from "../access/seal";
import { startSendingMessages } from "../due/start-due-work";
import { toJson } from "../work/to-json";
import { mustBeTheirs } from "./may-answer";
import {
  ABSENCE_ANSWERS,
  type AbsenceAnswer,
  MAX_WORDS,
  type MessageAnswer,
  type MessageAsks,
  listChoices,
  readAnswer,
  readAsks,
} from "./message-asks";
import { readStoredFile, storedFileSchema } from "./message-files";
import { writeReply } from "./write-reply";

function toAbsenceAnswer(choice: string | null): AbsenceAnswer | null {
  return ABSENCE_ANSWERS.find((one) => one === choice) ?? null;
}

/** "Thanks!" to "Ava is at school now" is a word to the office, unless somebody is looking for Ava again. */
function getAnsweredCase({ absence, asks }: { absence: Absence | null; asks: unknown }) {
  const isThere = readAsks(asks)?.kind === "arrived" && absence && readCase(absence).isSeen;
  return isThere ? null : (absence?.id ?? null);
}

/** Another page of a paper leaves the hour they answered. */
function getAnsweredAt({
  before,
  hasSaid,
  now,
}: {
  before: Date | null;
  hasSaid: boolean;
  now: Date;
}): Date {
  return hasSaid ? now : (before ?? now);
}

/** What they said last, with the papers they sent before it. */
function addPaper({
  asks,
  before,
  paper,
  said,
}: {
  asks: MessageAsks | null;
  before: MessageAnswer | null;
  paper: string | null;
  said: Omit<MessageAnswer, "papers"> | null;
}): MessageAnswer {
  const { choice, voice, words } = said ?? { choice: null, voice: null, words: null };

  return {
    choice: asks?.kind === "file" && paper ? "file" : choice,
    papers: [...new Set([...(before?.papers ?? []), ...(paper ? [paper] : [])])],
    voice,
    words,
  };
}

/**
 * What an adult says back, by a tap, in writing, by voice or with a paper. A tap is counted on the message, and
 * words go to whoever wrote it. It's the same from the page, a text or WhatsApp, and saying it twice or
 * changing one's mind keeps the last. A paper takes nothing's place: a form has a second page, and a doctor's note
 * comes after "Sick".
 */
export const answerMessage = defineSchoolChange({
  alsoChanges: ["attendance"],
  area: "messages",
  audiences: ["family"],
  input: z.strictObject({
    choice: z.string().max(MAX_WORDS).nullable(),
    deliveryId: uuidSchema(),
    file: storedFileSchema.nullable().default(null),
    voice: storedFileSchema.nullable().default(null),
    words: z.string().trim().max(MAX_WORDS).nullable(),
  }),
  isOnPhone: true,
  name: "answerMessage",
  output: z.object({
    /** What the school does with it: it's looking for their child now, or it knows. */
    next: z.enum(["known", "looking"]),
  }),
  run: async ({ actor, db, now, school }, { choice, deliveryId, file, voice, words }) => {
    await db.execute(
      sql`SELECT id FROM message_deliveries WHERE id = ${deliveryId}::uuid FOR UPDATE`,
    );

    const delivery = foundRow(
      await db.query.messageDeliveries.findFirst({
        where: { id: deliveryId },
        with: { message: { with: { absence: true } } },
      }),
    );

    const { message } = delivery;
    const asks = readAsks(message.asks);
    const sealed = words ? seal(words) : null;

    const paper = readStoredFile({ deliveryId, file });
    const heard = readStoredFile({ deliveryId, file: voice });
    const isKnownChoice = choice === null || listChoices(asks).includes(choice);
    const hasSaid = [choice, sealed, heard].some((part) => part !== null);

    if (!isKnownChoice || !(hasSaid || paper)) {
      return refuse("nothingSaid");
    }

    // Someone else's message can't be answered by whoever wrote it.
    if (delivery.personId !== actor.personId) {
      return refuse("ownMessage");
    }

    await mustBeTheirs({ adultId: actor.personId, childIds: delivery.childIds, db, now, school });

    const before = readAnswer(delivery.answer);
    const aboutId = getAnsweredCase(message);
    const isAnswer = choice !== null || aboutId !== null || paper !== null;
    const said = hasSaid ? { choice, voice: heard, words: sealed } : before;
    const answer = addPaper({ asks, before, paper, said });

    foundRow(
      await db
        .update(tables.messageDeliveries)
        .set({
          openedAt: delivery.openedAt ?? now,
          ...(isAnswer && {
            answer: toJson(answer),
            answeredAt: getAnsweredAt({ before: delivery.answeredAt, hasSaid, now }),
          }),
        })
        .where(eq(tables.messageDeliveries.id, deliveryId))
        .returning({ id: tables.messageDeliveries.id }),
    );

    const state = aboutId
      ? await answerAbsence({
          absenceId: aboutId,
          adultId: actor.personId,
          choice: toAbsenceAnswer(choice),
          db,
          deliveryId,
          file: paper,
          now,
          school,
          voice: heard,
          words: sealed,
        })
      : null;

    if (!aboutId && (sealed || heard)) {
      await writeReply({
        adultId: actor.personId,
        db,
        delivery,
        now,
        school,
        voice: heard,
        words: words ?? "",
      });
    }

    return {
      after: { choice: answer.choice, words: sealed },
      before: before && { choice: before.choice, words: before.words },
      output: { next: state === "alarm" ? ("looking" as const) : ("known" as const) },
    };
  },
  // "I didn't know" rings at the school now.
  starts: () => startSendingMessages(),
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});
