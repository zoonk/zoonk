import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { UNDO_DAYS, madeSchema } from "./_utils/list-contract";
import { oweListMove } from "./_utils/owe-list-move";

/**
 * Puts everything back as it was before a list, a lot at a time (`movePeople`). Whoever it added leaves, and
 * whoever never came in goes with it. A list still being added stops there and goes back from it.
 */
export const undoPeopleList = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ listId: uuidSchema() }),
  name: "undoPeopleList",
  needs: "runs",
  output: z.object({ removed: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { listId }) => {
    const list = await db.teamsImport.findFirst({ where: { id: listId, kind: "people" } });

    if (!list?.appliedAt) {
      return notThere();
    }

    const made = madeSchema.safeParse(list.made);
    const isLate = now.getTime() - list.appliedAt.getTime() > UNDO_DAYS * MS_PER_DAY;

    if (list.undoneAt || isLate || !made.success) {
      return refuse("tooLate");
    }

    const { added, changed, left } = made.data;

    const touched = [
      ...added,
      ...changed.map(({ id }) => id),
      ...left.map(({ personId }) => personId),
    ];

    const [owners, otherOwners] = await Promise.all([
      db.teamsPerson.count({ where: { id: { in: touched }, leftOn: null, role: "owns" } }),
      db.teamsPerson.count({
        where: {
          id: { notIn: touched },
          leftOn: null,
          role: "owns",
          stays: { some: { toDay: null } },
        },
      }),
    ]);

    if (owners > 0 && actor.role !== "owns") {
      return refuse("ownersOnly");
    }

    if (owners > 0 && otherOwners === 0) {
      return refuse("lastOwner");
    }

    await db.teamsImport.updateMany({
      data: { made: { ...made.data, state: "undoing" }, undoneAt: now },
      where: { id: listId },
    });

    await oweListMove(tx, { listId, organizationId: actor.organizationId, userId: actor.userId });

    return {
      aboutId: listId,
      after: null,
      before: { added: added.length, fileName: list.fileName },
      output: { removed: added.length },
    };
  },
  tool: false,
});
