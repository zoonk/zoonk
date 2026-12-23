import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { endStay, openStay } from "./stays";

/** Somebody leaves. Nothing of the company opens for them from their next tap. */
export const takeOutPerson = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({
    /** Their last day, when it passed already. */
    day: z.iso.date().optional(),
    personId: uuidSchema(),
  }),
  name: "takeOutPerson",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { day, personId }) => {
    const person = await db.teamsPerson.findFirst({ where: { id: personId, leftOn: null } });

    if (!person) {
      return notThere();
    }

    if (person.role === "owns" && actor.role !== "owns") {
      return refuse("ownersOnly");
    }

    const ended = await endStay(tx, {
      day: day ? new Date(day) : undefined,
      now,
      organizationId: actor.organizationId,
      personId,
    });

    if (ended === "lastOwner") {
      return refuse("lastOwner");
    }

    return {
      aboutId: personId,
      after: { there: false },
      before: { role: person.role, there: true },
      output: { personId },
    };
  },
  tool: false,
});

/** Somebody taken out by mistake, or back at the company. What they had finished is still there. */
export const bringBackPerson = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ personId: uuidSchema() }),
  name: "bringBackPerson",
  needs: "runs",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, now, tx }, { personId }) => {
    const opened = await openStay(tx, { now, organizationId: actor.organizationId, personId });

    if (opened === "notFound") {
      return notThere();
    }

    if (opened !== "opened") {
      return refuse(opened);
    }

    return {
      aboutId: personId,
      after: { there: true },
      before: { there: false },
      output: { personId },
    };
  },
  tool: false,
});
