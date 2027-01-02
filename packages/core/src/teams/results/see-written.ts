import { desc } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { toNudgeAbout } from "../messages/read-work-messages";
import { findClocked, findLeavesAt, leavesAtSchema } from "../messages/who-hears";
import { readToday } from "../people/_utils/read-today";

/** What whoever asks wrote to their people about one thing, the latest to each. Nobody hears of somebody else's. */
export const seeWritten = defineTeamsRead({
  input: z.strictObject({ id: uuidSchema(), kind: z.enum(["situation", "training"]) }),
  name: "seeWritten",
  needs: "leads",
  output: z.array(
    z.object({
      /** It leaves once a day about the same thing, so until that day passes another one wouldn't. */
      isSent: z.boolean(),
      leavesAt: leavesAtSchema,
      on: z.date(),
      personId: uuidSchema(),
      words: z.string(),
    }),
  ),
  reach: "people",
  run: async ({ actor, db, now }, about) => {
    const [messages, { timeZone, today }] = await Promise.all([
      db.query.teamsMessages.findMany({
        columns: { createdAt: true, day: true, personId: true, words: true },
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { about: toNudgeAbout({ about, fromId: actor.personId, words: "" }), kind: "nudge" },
      }),
      readToday(db, now),
    ]);

    const latest = [...Map.groupBy(messages, ({ personId }) => personId).values()];

    const people = await findClocked(
      db,
      latest.flatMap(([message]) => message?.personId ?? []),
    );

    return latest.flatMap(([message]) => {
      const person = people.find(({ id }) => id === message?.personId);

      return message
        ? [
            {
              isSent: message.day >= today,
              leavesAt: person
                ? findLeavesAt(person, { kind: "nudge", now, sentAt: message.createdAt })
                : null,
              on: getDateInTimeZone({ date: message.createdAt, timeZone }),
              personId: message.personId,
              words: message.words ?? "",
            },
          ]
        : [];
    });
  },
  tool: false,
});
