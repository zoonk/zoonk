import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { isLastOwner } from "../people/_utils/is-last-owner";
import { readToday } from "../people/_utils/read-today";
import { toIsoDay } from "../required/_utils/today";

/**
 * Says which day will be somebody's last, or that they stay after all. They go on until then, with a page of what
 * goes with them. The company's morning ends their stay once it passes.
 */
export const changeLastDay = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({
    /** Null when they stay. */
    day: z.iso.date().nullable(),
    personId: uuidSchema(),
  }),
  name: "changeLastDay",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now }, { day, personId }) => {
    const person = await db.teamsPerson.findFirst({ where: { id: personId, leftOn: null } });

    if (!person) {
      return notThere();
    }

    if (person.role === "owns" && actor.role !== "owns") {
      return refuse("ownersOnly");
    }

    const { today } = await readToday(db, now);
    const leavesOn = day ? new Date(day) : null;

    if (leavesOn && leavesOn < today) {
      return refuse("passed");
    }

    if (leavesOn && person.role === "owns" && (await isLastOwner(db, personId))) {
      return refuse("lastOwner");
    }

    await db.teamsPerson.updateMany({ data: { leavesOn }, where: { id: personId } });

    return {
      aboutId: personId,
      after: { day },
      before: { day: person.leavesOn && toIsoDay(person.leavesOn) },
      output: { personId },
    };
  },
  tool: false,
});

/** What can be done about somebody's place here: whether they ever came, and their last day once it's set. */
export const seePlace = defineTeamsRead({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seePlace",
  needs: "runs",
  output: z.object({
    hasCome: z.boolean(),
    hasEmail: z.boolean(),
    lastDay: z.iso.date().nullable(),
  }),
  reach: "people",
  run: async ({ db }, { personId }) => {
    const person = await db.teamsPerson.findFirst({ where: { id: personId, leftOn: null } });

    return person
      ? {
          hasCome: person.userId !== null,
          hasEmail: person.email !== null,
          lastDay: person.leavesOn && toIsoDay(person.leavesOn),
        }
      : notThere();
  },
  tool: false,
});
