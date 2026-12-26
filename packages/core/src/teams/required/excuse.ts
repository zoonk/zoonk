import { eq, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { refuseThemselves } from "./_utils/themselves";

const MAX_WHY = 200;

/**
 * For this one training, such as since they took it elsewhere. Somebody who's out is `sayAway`, which holds
 * for everything of theirs.
 */
export const excusePerson = defineTeamsChange({
  input: z.strictObject({
    until: z.iso.date().nullable(),
    why: z.string().trim().max(MAX_WHY).nullable(),
    workId: uuidSchema(),
  }),
  name: "excusePerson",
  needs: "leads",
  output: z.object({ workId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db }, { until, why, workId }) => {
    const work = await db.query.teamsWorks.findFirst({
      where: { doneOn: { isNull: true }, id: workId, person: { leftOn: { isNull: true } } },
    });

    if (!work) {
      return notThere();
    }

    refuseThemselves(actor, [work.personId]);
    const excusedWhy = until && why ? why : null;

    await db
      .update(tables.teamsWorks)
      .set({ excusedUntil: until ? new Date(until) : null, excusedWhy })
      .where(eq(tables.teamsWorks.id, workId));

    return {
      aboutId: work.personId,
      after: { trainingId: work.trainingId, until, why: excusedWhy },
      before: { until: work.excusedUntil?.toISOString() ?? null, why: work.excusedWhy },
      output: { workId },
    };
  },
  tool: false,
});
