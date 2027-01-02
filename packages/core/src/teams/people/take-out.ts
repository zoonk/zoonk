import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { type TeamsActor } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { byName } from "./_utils/by-name";
import { findToChange } from "./_utils/find-to-change";
import { readToday } from "./_utils/read-today";
import { bringBack, endStay } from "./stays";
import { type TakenOut, giveBack, readHeld, readTakenOut, toDate } from "./what-they-held";

/** Nothing of the company opens for them from their next tap. */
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
    const person = await findToChange(db, { actor, personId });

    const { today } = await readToday(db, now);
    const saidLate = day && new Date(day) < today ? new Date(day) : undefined;

    const { organizationId } = actor;
    const held = await readHeld(tx, { now, organizationId, personId });
    const ended = await endStay(tx, { now, organizationId, personId, saidLate });

    if (ended === "lastOwner") {
      return refuse("lastOwner");
    }

    return {
      aboutId: personId,
      after: { ...(saidLate && { day: day ?? null }), there: false },
      before: { held: await held.finish(), role: person.role, there: true },
      output: { personId },
    };
  },
  tool: false,
});

/** The last day somebody had set before they were taken out. Nobody took that back, so it stands while it's ahead. */
async function keepLastDay(
  tx: TransactionClient,
  {
    now,
    organizationId,
    personId,
    taken,
  }: { now: Date; organizationId: string; personId: string; taken: TakenOut | null },
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const leavesOn = toDate(taken?.held.leavesOn ?? null);

  if (leavesOn && leavesOn >= (await readToday(db, now)).today) {
    await db
      .update(tables.teamsPeople)
      .set({ leavesOn })
      .where(eq(tables.teamsPeople.id, personId));
  }
}

type Back = { leads: string[]; role: TakenOut["role"] };

function mayGive(actor: Pick<TeamsActor, "role">, role: TakenOut["role"]): boolean {
  return role !== "learns" && (role !== "owns" || actor.role === "owns");
}

async function undo(
  tx: TransactionClient,
  { actor, personId, taken }: { actor: TeamsActor; personId: string; taken: TakenOut },
): Promise<Back> {
  const { organizationId } = actor;
  const leads = await giveBack(tx, { held: taken.held, organizationId, personId });

  if (!mayGive(actor, taken.role)) {
    return { leads, role: "learns" };
  }

  await systemDb(tx, organizationId)
    .update(tables.teamsPeople)
    .set({ role: taken.role, roleSince: toDate(taken.held.roleSince) })
    .where(eq(tables.teamsPeople.id, personId));

  return { leads, role: taken.role };
}

/**
 * The same day it undoes that press whole. Later they come back as somebody who learns, and it answers what
 * they were before. Nobody writes to them: for a mistake of a minute there's nothing to say.
 */
export const bringBackPerson = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ personId: uuidSchema() }),
  name: "bringBackPerson",
  needs: "runs",
  output: z.object({
    lost: z.object({
      leads: z.array(z.string()),
      role: z.enum(["writes", "runs", "owns"]).nullable(),
    }),
    personId: uuidSchema(),
    waitsForPlan: z.boolean(),
  }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { personId }) => {
    const { organizationId } = actor;

    const wasOut = await db.$count(
      tables.teamsPeople,
      matching.teamsPeople({ id: personId, leftOn: { isNotNull: true } }),
    );
    // Read before they're in, while the day they left is still there.
    const taken = wasOut ? await readTakenOut(tx, { now, organizationId, personId }) : null;
    const back = await bringBack(tx, { now, organizationId, personId });

    if (back === "notFound") {
      return notThere();
    }

    if (back === "closed" || back === "taken") {
      return refuse(back);
    }

    await keepLastDay(tx, { now, organizationId, personId, taken });

    const { leads, role }: Back = taken?.isToday
      ? await undo(tx, { actor, personId, taken })
      : { leads: [], role: "learns" };

    const lostTeams = await db.query.teamsGroups.findMany({
      columns: { name: true },
      where: {
        id: { in: taken?.held.leads.map(({ groupId }) => groupId) ?? [], notIn: [...leads] },
        ...(taken?.isToday && { NOT: { people: { leads: true } } }),
      },
    });

    const lostRole = taken && taken.role !== role && taken.role !== "learns" ? taken.role : null;

    return {
      aboutId: personId,
      after: { ...(taken && { role }), there: true },
      before: { there: false },
      isRepeat: !wasOut,
      output: {
        lost: { leads: lostTeams.toSorted(byName).map(({ name }) => name), role: lostRole },
        personId,
        waitsForPlan: back === "needsPlan",
      },
    };
  },
  tool: false,
});
