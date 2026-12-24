import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { oweMessages } from "../messages/owe-message";
import { toNudgeAbout } from "../messages/read-work-messages";
import { GIVE_LOT } from "../work/give-lot";

const MAX_WORDS = 1000;

/**
 * What whoever leads them wrote, to each of these people alone and never as a list. It leaves inside their
 * working hours, once a day about the same thing.
 */
export const writeToPeople = defineTeamsChange({
  input: z.strictObject({
    about: z.strictObject({ id: uuidSchema(), kind: z.enum(["situation", "training"]) }),
    personIds: z.array(uuidSchema()).min(1).max(GIVE_LOT),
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
      about.kind === "training"
        ? db.teamsTraining.findFirst({ where: { id: about.id } })
        : db.teamsSituation.findFirst({ where: { id: about.id } }),
    ]);

    if (people !== ids.length || !thing) {
      return notThere();
    }

    await oweMessages(tx, {
      about: toNudgeAbout({ fromId: actor.personId, kind: about.kind, thingId: about.id }),
      kind: "nudge",
      personIds: ids,
      words,
    });

    return {
      aboutId: about.id,
      after: { people, title: thing.title, words },
      before: null,
      output: { people },
    };
  },
  tool: false,
});
