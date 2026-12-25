import "server-only";
import { type Absence } from "@zoonk/db";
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

/**
 * What an adult says back, by a tap, in writing, by voice or with a paper. A tap is counted on the message, and
 * words go to whoever wrote it. It's the same from the page, a text or WhatsApp, and saying it twice or
 * changing one's mind keeps the last.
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
  run: async ({ actor, db, now, school }, { choice, deliveryId, file, voice, words: said }) => {
    await db.$queryRaw`SELECT id FROM message_deliveries WHERE id = ${deliveryId}::uuid FOR UPDATE`;

    const delivery = await db.messageDelivery.findUniqueOrThrow({
      include: { message: { include: { absence: true } } },
      where: { id: deliveryId },
    });

    const { message } = delivery;
    const asks = readAsks(message.asks);
    const sealed = said ? seal(said) : null;

    const files = {
      file: readStoredFile({ deliveryId, file }),
      voice: readStoredFile({ deliveryId, file: voice }),
    };

    const isKnownChoice = choice === null || listChoices(asks).includes(choice);
    const isEmpty = [choice, sealed, files.file, files.voice].every((part) => part === null);

    if (!isKnownChoice || isEmpty) {
      return refuse("nothingSaid");
    }

    // Someone else's message can't be answered by whoever wrote it.
    if (delivery.personId !== actor.personId) {
      return refuse("ownMessage");
    }

    await mustBeTheirs({ adultId: actor.personId, childIds: delivery.childIds, db, now, school });

    const before = readAnswer(delivery.answer);
    const aboutId = getAnsweredCase(message);
    const isAnswer = choice !== null || aboutId !== null || Boolean(files.file);
    const answer = { choice: files.file ? "file" : choice, ...files, words: sealed };

    await db.messageDelivery.update({
      data: {
        openedAt: delivery.openedAt ?? now,
        ...(isAnswer && { answer: toJson(answer), answeredAt: now }),
      },
      where: { id: deliveryId },
    });

    const state = aboutId
      ? await answerAbsence({
          absenceId: aboutId,
          adultId: actor.personId,
          choice: toAbsenceAnswer(choice),
          db,
          deliveryId,
          file: files.file,
          now,
          school,
          voice: files.voice,
          words: sealed,
        })
      : null;

    if (!aboutId && (sealed || files.voice)) {
      await writeReply({
        adultId: actor.personId,
        db,
        delivery,
        now,
        school,
        voice: files.voice,
        words: said ?? "",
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
