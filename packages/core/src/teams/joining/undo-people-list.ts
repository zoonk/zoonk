import { eq, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { findToUndo } from "./_utils/dropped-list";
import { madeSchema } from "./_utils/list-contract";
import { oweListMove } from "./_utils/owe-list-move";

/**
 * A lot at a time (`movePeople`). Whoever it added leaves, and whoever never came in goes with it. A list
 * still being added stops there and goes back from it.
 */
export const undoPeopleList = defineTeamsChange({
  changesPeople: true,
  input: z.strictObject({ listId: uuidSchema() }),
  name: "undoPeopleList",
  needs: "runs",
  output: z.object({ removed: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { listId }) => {
    const list = await findToUndo(db, { kind: "people", listId, now });
    const made = madeSchema.safeParse(list.made);

    if (!made.success) {
      return refuse("tooLate");
    }

    const { added, changed, left } = made.data;

    const touched = [
      ...added,
      ...changed.map(({ id }) => id),
      ...left.map(({ personId }) => personId),
    ];

    const [owners, otherOwners] = await Promise.all([
      db.$count(
        tables.teamsPeople,
        matching.teamsPeople({ id: { in: [...touched] }, leftOn: { isNull: true }, role: "owns" }),
      ),
      db.$count(
        tables.teamsPeople,
        matching.teamsPeople({
          id: { notIn: [...touched] },
          leftOn: { isNull: true },
          role: "owns",
          stays: { toDay: { isNull: true } },
        }),
      ),
    ]);

    if (owners > 0 && actor.role !== "owns") {
      return refuse("ownersOnly");
    }

    if (owners > 0 && otherOwners === 0) {
      return refuse("lastOwner");
    }

    await db
      .update(tables.teamsImports)
      .set({ made: { ...made.data, state: "undoing" }, undoneAt: now })
      .where(eq(tables.teamsImports.id, listId));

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
