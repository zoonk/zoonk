import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { readToday } from "./_utils/read-today";
import { bringBack, endStay } from "./stays";

/** Somebody leaves. Nothing of the company opens for them from their next tap. */
export const takeOutPerson = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({
    /** Their last day, when it passed already. The record says it, and they count until today. */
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

    const { today } = await readToday(db, now);
    const saidLate = day && new Date(day) < today ? new Date(day) : undefined;

    const ended = await endStay(tx, {
      now,
      organizationId: actor.organizationId,
      personId,
      saidLate,
    });

    if (ended === "lastOwner") {
      return refuse("lastOwner");
    }

    return {
      aboutId: personId,
      after: { ...(saidLate && { day: day ?? null }), there: false },
      before: { role: person.role, there: true },
      output: { personId },
    };
  },
  tool: false,
});

/**
 * Somebody taken out by mistake, or back at the company, with what they started and finished. A role and a team
 * they led are given again by hand. Nobody writes to them: for a mistake of a minute there's nothing to say.
 */
export const bringBackPerson = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ personId: uuidSchema() }),
  name: "bringBackPerson",
  needs: "runs",
  output: z.object({ personId: uuidSchema(), waitsForPlan: z.boolean() }),
  reach: "people",
  run: async ({ actor, now, tx }, { personId }) => {
    const back = await bringBack(tx, { now, organizationId: actor.organizationId, personId });

    if (back === "notFound") {
      return notThere();
    }

    if (back === "closed" || back === "taken") {
      return refuse(back);
    }

    return {
      aboutId: personId,
      after: { there: true },
      before: { there: false },
      output: { personId, waitsForPlan: back === "needsPlan" },
    };
  },
  tool: false,
});
