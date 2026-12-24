import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange } from "../access/define-school-capability";
import { getReadingNotice } from "./family-words/reading-notice";
import { getSchoolLanguage } from "./read-message";
import { sendToEveryone } from "./send-message";

/**
 * Tells every family that a device may listen to their child read, before it does. The words are ours in each of
 * their languages, and what they write back goes to whoever sent it.
 */
export const tellAboutReading = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "messages",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "tellAboutReading",
  output: z.object({ people: z.int() }),
  run: async ({ actor, db, now, school }) => {
    const language = getSchoolLanguage(school);

    const { after, before, output } = await sendToEveryone({
      asks: { kind: "readingAloud" },
      db,
      language,
      now,
      school,
      senderId: actor.personId,
      words: getReadingNotice(language).join("\n\n"),
    });

    return { after, before, output: { people: output.people } };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
  timeout: 20_000,
});
