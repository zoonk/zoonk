import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { readCoverage } from "../required/_utils/coverage";
import { findTraining } from "./_utils/find-training";
import { findWhoseDay } from "./_utils/whose-day";

/** By name, before anybody is written to. A day is only ever said to whoever's it is. */
export const listToRemind = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "listToRemind",
  needs: "leads",
  output: z.object({
    dueOn: z.date().nullable(),
    people: z.array(shownPersonSchema),
    title: z.string(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db: client, now }, { trainingId }) => {
    const [training, { today }] = await Promise.all([
      findTraining(client, trainingId),
      readToday(client, now),
    ]);

    const coverage = await readCoverage(client, { today, trainingIds: [trainingId] });
    const waiting = coverage(trainingId).missing.filter(({ excused }) => !excused);
    const { dueOn, people } = findWhoseDay(waiting, today);
    const lookOf = await client.findLooks(people.map(({ id }) => id));

    return {
      dueOn,
      people: people.map(({ id, name }) => ({ id, look: lookOf(id), name })),
      title: training.title,
      today,
    };
  },
  tool: false,
});
