import { foundRow, tables } from "@zoonk/db";
import "server-only";
import { z } from "zod";
import { toCents, toMicros } from "../../brands/billing/_utils/bill-amounts";
import { readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { noteNewLimit } from "../../brands/billing/_utils/note-new-limit";
import { defineTeamsChange } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { finishWhoWaited } from "../trainings/finish-who-waited";

const COLUMN = { calls: "callsOn", chats: "chatsOn", help: "helpOn" } as const;

const MAX_LIMIT_CENTS = 10_000_000_000;

/**
 * Whoever runs it turns a use of AI off, and only an owner turns it on again. Off stops the next start and never
 * what's going on, so it's read and changed under the same lock.
 */
export const switchUse = defineTeamsChange({
  input: z.strictObject({ on: z.boolean(), what: z.enum(["calls", "chats", "help"]) }),
  name: "switchUse",
  needs: "runs",
  output: z.object({ on: z.boolean() }),
  reach: "company",
  run: async ({ actor, db, tx }, { on, what }) => {
    if (on && actor.role !== "owns") {
      return refuse("ownersOnly");
    }

    const { organizationId, userId } = actor;
    await lockBill(tx, organizationId);
    const { [COLUMN[what]]: was } = await db.query.teamsCompanies.findFirst().then(foundRow);
    await db.update(tables.teamsCompanies).set({ [COLUMN[what]]: on });

    // A course that waits only for its practice is done once nobody can practice.
    if (!on && what !== "help") {
      await finishWhoWaited(tx, { organizationId, userId });
    }

    return { after: { [what]: on }, before: { [what]: was }, output: { on } };
  },
  tool: false,
});

/** Lowering it saves money, so whoever runs it may. Raising it or taking it away spends more, so an owner does. */
export const setAiLimit = defineTeamsChange({
  input: z.strictObject({ limitCents: z.int().positive().max(MAX_LIMIT_CENTS).nullable() }),
  name: "setAiLimit",
  needs: "runs",
  output: z.object({ limitCents: z.int().nullable() }),
  reach: "company",
  run: async ({ actor: { organizationId, role }, db, now, tx }, { limitCents }) => {
    await lockBill(tx, organizationId);
    const { limitMicros } = await readBillTerms(tx, organizationId);
    const before = limitMicros === null ? null : toCents(limitMicros);
    const allowsMore = before !== null && (limitCents === null || limitCents > before);

    if (allowsMore && role !== "owns") {
      return refuse("ownersOnly");
    }

    await db
      .update(tables.teamsCompanies)
      .set({ aiLimitMicros: limitCents === null ? null : toMicros(limitCents) });

    await noteNewLimit(tx, { now, organizationId });

    return { after: { limitCents }, before: { limitCents: before }, output: { limitCents } };
  },
  tool: false,
});
