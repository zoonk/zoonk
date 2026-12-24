import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { oweMessages } from "../messages/owe-message";
import { toNudgeAbout } from "../messages/read-work-messages";

const MAX_WORDS = 1000;

/** Everybody at the biggest company there is: a reminder goes to whoever still has a training. */
const MOST_PEOPLE = 5000;

function findThing(db: PeopleDb, { id, kind }: { id: string; kind: "situation" | "training" }) {
  return kind === "training"
    ? db.teamsTraining.findFirst({ where: { id } })
    : db.teamsSituation.findFirst({ where: { id } });
}

/**
 * What whoever leads them wrote, to each of these people alone and never as a list. It leaves inside their
 * working hours, once a day about the same thing.
 */
export const writeToPeople = defineTeamsChange({
  input: z.strictObject({
    /** Something they have to do. Left out, it's about whatever the words say. */
    about: z.strictObject({ id: uuidSchema(), kind: z.enum(["situation", "training"]) }).optional(),
    personIds: z.array(uuidSchema()).min(1).max(MOST_PEOPLE),
    words: z.string().trim().min(1).max(MAX_WORDS),
  }),
  name: "writeToPeople",
  needs: "leads",
  output: z.object({ people: z.int() }),
  reach: "people",
  run: async ({ actor, db, tx }, { about, personIds, words }) => {
    const ids = [...new Set(personIds)];

    const [people, thing] = await Promise.all([
      db.teamsPerson.count({ where: { id: { in: ids }, leftOn: null } }),
      about && findThing(db, about),
    ]);

    if (people !== ids.length || (about && !thing)) {
      return notThere();
    }

    await oweMessages(tx, {
      about: toNudgeAbout({ about, fromId: actor.personId, words }),
      kind: "nudge",
      personIds: ids,
      words,
    });

    return {
      aboutId: about?.id,
      after: { people, title: thing?.title ?? null, words },
      before: null,
      output: { people },
    };
  },
  tool: false,
});
