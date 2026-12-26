import { tables } from "@zoonk/db";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere } from "../access/teams-answer";
import { oweMessages } from "../messages/owe-message";
import { toNudgeAbout } from "../messages/read-work-messages";
import { findWhoHears, hearsSchema } from "../messages/who-hears";

const MAX_WORDS = 1000;

const MOST_PEOPLE = 5000;

function findThing(db: PeopleDb, { id, kind }: { id: string; kind: "situation" | "training" }) {
  return kind === "training"
    ? db.query.teamsTrainings.findFirst({ where: { id } })
    : db.query.teamsSituations.findFirst({ where: { id } });
}

/**
 * To each of these people alone and never as a list. It leaves inside their working hours, once a day about
 * the same thing.
 */
export const writeToPeople = defineTeamsChange({
  input: z.strictObject({
    about: z.strictObject({ id: uuidSchema(), kind: z.enum(["situation", "training"]) }).optional(),
    personIds: z.array(uuidSchema()).min(1).max(MOST_PEOPLE),
    words: z.string().trim().min(1).max(MAX_WORDS),
  }),
  name: "writeToPeople",
  needs: "leads",
  output: hearsSchema,
  reach: "people",
  run: async ({ actor, db, now, tx }, { about, personIds, words }) => {
    const ids = [...new Set(personIds)];

    const [people, thing] = await Promise.all([
      db.$count(
        tables.teamsPeople,
        matching.teamsPeople({ id: { in: [...ids] }, leftOn: { isNull: true } }),
      ),
      about && findThing(db, about),
    ]);

    if (people !== ids.length || (about && !thing)) {
      return notThere();
    }

    const hears = await findWhoHears(db, { kind: "nudge", now, personIds: ids });

    await oweMessages(tx, {
      about: toNudgeAbout({ about, fromId: actor.personId, words }),
      kind: "nudge",
      personIds: ids,
      words,
    });

    return {
      aboutId: about?.id,
      after: { people: hears.people, title: thing?.title ?? null, words },
      before: null,
      output: hears,
    };
  },
  tool: false,
});
