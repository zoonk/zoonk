import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerAbsence } from "../absences/settle-absence";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { seal } from "../access/seal";
import { startSendingMessages } from "../due/start-due-work";
import { toJson } from "../work/to-json";
import { mustBeTheirs } from "./may-answer";
import { MAX_WORDS, readAnswer } from "./message-asks";
import { readStoredFile, storedFileSchema } from "./message-files";

/**
 * Words from a phone that may be about a missing child, or about something else that was written there. Somebody at
 * the office reads them now, and nothing counts as answered: the adult is still asked, and so is everyone else.
 */
export const bringWords = defineSchoolChange({
  alsoChanges: ["attendance"],
  area: "messages",
  audiences: ["family"],
  input: z.strictObject({
    deliveryId: uuidSchema(),
    voice: storedFileSchema.nullable(),
    words: z.string().trim().max(MAX_WORDS),
  }),
  name: "bringWords",
  notOnPhone: "step",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { deliveryId, voice: sent, words: said }) => {
    await db.$queryRaw`SELECT id FROM message_deliveries WHERE id = ${deliveryId}::uuid FOR UPDATE`;

    const { answer, childIds, message, personId } = await db.messageDelivery.findUniqueOrThrow({
      include: { message: true },
      where: { id: deliveryId },
    });

    const voice = readStoredFile({ deliveryId, file: sent });
    const words = said ? seal(said) : null;

    if (!message.absenceId || personId !== actor.personId || (!words && !voice)) {
      return refuse("nothingSaid");
    }

    await mustBeTheirs({ adultId: personId, childIds, db, now, school });

    const before = readAnswer(answer);

    // What they tapped stays as they said it.
    await db.messageDelivery.update({
      data: {
        answer: toJson({
          choice: before?.choice ?? null,
          voice: voice ?? before?.voice ?? null,
          words: words ?? before?.words ?? null,
        }),
      },
      where: { id: deliveryId },
    });

    await answerAbsence({
      absenceId: message.absenceId,
      adultId: personId,
      choice: null,
      db,
      now,
      words,
    });

    return { after: { words }, before: null, output: {} };
  },
  starts: () => startSendingMessages(),
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});
