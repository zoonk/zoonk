import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { readListToAdd } from "./_utils/known-people";
import { type Agreed, MAX_ROWS, NOTHING_MADE } from "./_utils/list-contract";
import { oweListMove } from "./_utils/owe-list-move";
import { planList } from "./list/plan-list";

/**
 * Works the plan out again under the company's lock, keeps exactly that, and owes the moving (`movePeople`).
 * Agreed to twice, it moves once.
 */
export const applyPeopleList = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({
    /** Whether two teams are one, or two people. One left out is two. */
    answers: z.record(z.string(), z.boolean()).default({}),
    left: z.array(uuidSchema()).max(MAX_ROWS).default([]),
    listId: uuidSchema(),
    /** The lines and new teams taken out before adding. */
    out: z.array(z.string()).max(MAX_ROWS).default([]),
  }),
  name: "applyPeopleList",
  needs: "runs",
  output: z.object({
    added: z.int().nonnegative(),
    changed: z.int().nonnegative(),
    left: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { answers, left, listId, out }) => {
    const { dropped, list, there } = await readListToAdd(db, { actor, listId });
    const plan = planList({ ...there, ...dropped, answers, isFile: list.fileName !== null, out });

    const missing = new Set(plan.missing.map(({ id }) => id));

    const agreed: Agreed = {
      add: plan.added,
      change: plan.changed,
      leads: plan.leads,
      leave: left.filter((id) => missing.has(id)),
      there: plan.there.map(({ id }) => id),
    };

    await db
      .update(tables.teamsImports)
      .set({ appliedAt: now, made: NOTHING_MADE, rows: agreed })
      .where(eq(tables.teamsImports.id, listId));

    await oweListMove(tx, { listId, organizationId: actor.organizationId, userId: actor.userId });

    const output = {
      added: agreed.add.length,
      changed: agreed.change.length,
      left: agreed.leave.length,
    };

    return { aboutId: listId, after: { fileName: list.fileName, ...output }, before: null, output };
  },
  tool: false,
});
