import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findOpenList, readWhatsThere } from "./_utils/known-people";
import { type Agreed, MAX_ROWS, NOTHING_MADE } from "./_utils/list-contract";
import { oweListMove } from "./_utils/owe-list-move";
import { planList } from "./list/plan-list";

/**
 * Agrees to a list: works the plan out again under the company's lock, keeps exactly that, and owes the moving,
 * which goes a lot at a time (`movePeople`). Agreed to twice, it moves once.
 */
export const applyPeopleList = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({
    /** The answer to each doubt: whether it's the same person, or the same team. One left out is two. */
    answers: z.record(z.string(), z.boolean()).default({}),
    /** Who, of the ones missing on this list, left. */
    left: z.array(uuidSchema()).max(MAX_ROWS).default([]),
    listId: uuidSchema(),
  }),
  name: "applyPeopleList",
  needs: "runs",
  output: z.object({
    added: z.int().nonnegative(),
    changed: z.int().nonnegative(),
    left: z.int().nonnegative(),
  }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { answers, left, listId }) => {
    const list = await db.teamsImport.findFirst({ where: { id: listId, kind: "people" } });

    if (!list) {
      return notThere();
    }

    if (list.appliedAt) {
      return refuse("alreadyAdded");
    }

    const [open, there] = await Promise.all([findOpenList(db, listId), readWhatsThere(db, actor)]);

    if (!open) {
      return notThere();
    }

    const plan = planList({
      ...there,
      answers,
      isFile: list.fileName !== null,
      listed: open.listed,
    });

    const missing = new Set(plan.missing.map(({ id }) => id));

    const agreed: Agreed = {
      add: plan.added,
      change: plan.changed,
      leave: left.filter((id) => missing.has(id)),
    };

    await db.teamsImport.updateMany({
      data: { appliedAt: now, made: NOTHING_MADE, rows: agreed },
      where: { id: listId },
    });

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
