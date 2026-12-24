import "server-only";
import { z } from "zod";
import { MICROS_PER_CENT, toCents } from "../../brands/billing/_utils/bill-amounts";
import { readBillTerms } from "../../brands/billing/_utils/bill-terms";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { noteBill } from "../../brands/billing/_utils/note-bill";
import { openPeriod } from "../../brands/billing/_utils/period";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { defineTeamsChange } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";

const COLUMN = { calls: "callsOn", chats: "chatsOn", help: "helpOn" } as const;

/** The largest a screen can ask for, in cents: far above any bill, and safe as a number. */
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
    const { [COLUMN[what]]: was } = await db.teamsCompany.findFirstOrThrow();
    await db.teamsCompany.updateMany({ data: { [COLUMN[what]]: on }, where: {} });

    // A course that waits only for its practice is done once nobody can practice.
    if (!on && what !== "help") {
      await oweFollowUps({
        db: tx,
        followUps: [{ input: { job: "finishWithoutPractice", organizationId }, kind: "teams" }],
        userId,
      });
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

    await db.teamsCompany.updateMany({
      data: {
        aiLimitMicros: limitCents === null ? null : BigInt(limitCents) * BigInt(MICROS_PER_CENT),
      },
      where: {},
    });

    const period = await openPeriod(tx, { now, organizationId });

    // A new limit is a new line to cross, so the owners hear about it again.
    if (period) {
      await tx.brandBillNotice.deleteMany({
        where: { kind: { in: ["limitNear", "limitReached"] }, periodId: period.id },
      });

      await noteBill(tx, { period, terms: await readBillTerms(tx, organizationId) });
    }

    return { after: { limitCents }, before: { limitCents: before }, output: { limitCents } };
  },
  tool: false,
});
