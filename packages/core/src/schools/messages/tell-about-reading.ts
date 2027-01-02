import "server-only";
import { type Filter, jsonAt, matching, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { startSendingMessages } from "../due/start-due-work";
import { getReadingNotice } from "./family-words/reading-notice";
import { getSchoolLanguage } from "./read-message";
import { sendToEveryone } from "./send-message";
import { TAKE_BACK_MS } from "./write-message";

/** The one message that told them. */
export const ABOUT_READING = {
  RAW: (row) => jsonAt(row.asks, ["kind"]).eq("readingAloud"),
} satisfies Filter<"schoolMessages">;

/**
 * Tells every family that a device listens to their child read aloud and speak a language. The words are ours in each of
 * their languages, and what they write back goes to whoever sent it. Once for a school: whoever presses second, on
 * any screen, finds it sent.
 */
export const tellAboutReading = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "messages",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "tellAboutReading",
  needsLessons: true,
  output: z.object({ people: z.int() }),
  run: async ({ actor, db, now, school }) => {
    // Held until this is saved, so the second of two at once sees the first one's.
    await db.execute(sql`
      SELECT pg_advisory_xact_lock(hashtextextended(${`tellAboutReading:${school.id}`}, 0))::text`);

    if ((await db.$count(tables.schoolMessages, matching.schoolMessages(ABOUT_READING))) > 0) {
      return refuse("alreadyTold");
    }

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
  starts: ({ now }) => startSendingMessages(new Date(now.getTime() + TAKE_BACK_MS)),
  target: ({ schoolId }) => ({ school: schoolId }),
  timeout: 20_000,
});
