import "server-only";
import { jsonAt } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { readAsks } from "../messages/message-asks";
import { pickLanguage, readMessageFor } from "../messages/read-message";
import { readPlacesNow } from "../people/place-now";

const wordsSchema = z.object({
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
    const { groups, own } = await readPlacesNow(db, { now, personId, school });

    const reader = await db.query.schoolPeople.findFirst({
      where: { id: actor.personId },
      with: { contacts: { orderBy: { createdAt: "asc" } } },
    });

    if (!own || !reader) {
      return [];
    }

    const language = pickLanguage({ contacts: reader.contacts, person: reader, school });

    const messages = await db.query.schoolMessages.findMany({
      where: {
        RAW: (row) => jsonAt(row.asks, ["kind"]).eq("report"),
        aboutId: personId,
        senderId: { isNull: true },
      },
    });

    const placeIds = new Set([own, ...groups].map(({ id }) => id));

    const mine = messages.flatMap((message) => {
      const asks = readAsks(message.asks);
      const isMine = asks?.kind === "report" && placeIds.has(asks.enrollmentId);
      return isMine ? [{ asks, message }] : [];
    });

    const told = await Promise.all(
      mine.map(async ({ asks, message }) => {
        const read = await readMessageFor({ childIds: [], db, language, message });

        return {
          lines: read.lines.map(({ original, subjectKey, words }) => ({
            original,
            subjectKey,
            words,
          })),
          termKey: asks.termKey,
          writtenIn: read.language,
        };
      }),
    );

    // A group beside their class tells of its own subject apart.
    return [...Map.groupBy(told, ({ termKey }) => termKey).values()].flatMap((same) => {
      const [first] = same;
      return first ? [{ ...first, lines: same.flatMap(({ lines }) => lines) }] : [];
    });
  },
  target: ({ personId }) => ({ person: personId }),
});
