import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { noteFamilyWords } from "../absences/settle-absence";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { seal } from "../access/seal";
import { startSendingMessages } from "../due/start-due-work";
import { mustBeTheirs } from "./may-answer";
import { MAX_WORDS } from "./message-asks";
import { readStoredFile, storedFileSchema } from "./message-files";

/**
 * Words from a phone, on a day one of its children has an open case, which may be about something else. Somebody at the
 * office reads them beside the case now, and nothing counts as answered.
 */
export const bringWords = defineSchoolChange({
  alsoChanges: ["attendance"],
  area: "messages",
  audiences: ["family"],
  input: z.strictObject({
    childId: uuidSchema(),
    deliveryId: uuidSchema(),
    voice: storedFileSchema.nullable(),
    words: z.string().trim().max(MAX_WORDS),
  }),
  name: "bringWords",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { childId, deliveryId, voice: sent, words: said }) => {
    const { childIds, personId } = foundRow(
      await db.query.messageDeliveries.findFirst({ where: { id: deliveryId } }),
    );

    const pathname = readStoredFile({ deliveryId, file: sent });
    const words = said ? seal(said) : null;

    if (personId !== actor.personId || (!words && !pathname)) {
      return refuse("nothingSaid");
    }

    if (!childIds.includes(childId)) {
      return refuse("notFound");
    }

    await mustBeTheirs({ adultId: personId, childIds: [childId], db, now, school });

    const voice = pathname ? { deliveryId, pathname } : null;
    const note = { adultId: personId, childId, db, now, school, voice, words };
    const isNoted = await noteFamilyWords(note);
    return isNoted ? { after: { words }, before: null, output: {} } : refuse("noOpenCase");
  },
  starts: () => startSendingMessages(),
  target: ({ deliveryId }) => ({ delivery: deliveryId }),
});
