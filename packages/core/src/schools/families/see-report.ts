import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { openOn } from "../access/school-day";
import { readAsks } from "../messages/message-asks";
import { pickLanguage, readMessageFor } from "../messages/read-message";

const wordsSchema = z.object({
  /** One thing to do at home. Empty where no model may help. */
  idea: z.string(),
  /** What each teacher wrote, by subject, in the reader's language. `original` says which words these are. */
  lines: z.array(z.object({ original: z.string(), subjectKey: z.string(), words: z.string() })),
  termKey: z.string(),
  writtenIn: z.string(),
});

/** What the school told a family about each term of this year, put in the language they read. */
export const seeReportWords = defineSchoolRead({
  area: "marks",
  audiences: ["family"],
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seeReportWords",
  output: z.array(wordsSchema),
  run: async ({ actor, db, now, school }, { personId }) => {
    const enrollment = await db.enrollment.findFirst({
      orderBy: { startsOn: "desc" },
      where: { AND: openOn({ now, schools: [school] }), kind: "main", personId },
    });

    const reader = await db.schoolPerson.findUnique({
      include: { contacts: { orderBy: { createdAt: "asc" } } },
      where: { id: actor.personId },
    });

    if (!enrollment || !reader) {
      return [];
    }

    const language = pickLanguage({ contacts: reader.contacts, person: reader, school });

    const messages = await db.schoolMessage.findMany({
      where: { aboutId: personId, asks: { equals: "report", path: ["kind"] }, senderId: null },
    });

    const mine = messages.flatMap((message) => {
      const asks = readAsks(message.asks);
      const isMine = asks?.kind === "report" && asks.enrollmentId === enrollment.id;
      return isMine ? [{ asks, message }] : [];
    });

    return Promise.all(
      mine.map(async ({ asks, message }) => {
        const read = await readMessageFor({ childIds: [], db, language, message });

        return {
          idea: read.words,
          lines: read.lines.map(({ subjectKey, words }, index) => ({
            original: asks.lines[index]?.words ?? "",
            subjectKey,
            words,
          })),
          termKey: asks.termKey,
          writtenIn: read.language,
        };
      }),
    );
  },
  target: ({ personId }) => ({ person: personId }),
});
