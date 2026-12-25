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
    const work = await db.teamsWork.findFirst({
      where: { doneOn: null, id: workId, person: { leftOn: null } },
    });

    if (!work) {
      return notThere();
    }

    refuseThemselves(actor, [work.personId]);
    const excusedWhy = until && why ? why : null;

    await db.teamsWork.updateMany({
      data: { excusedUntil: until && new Date(until), excusedWhy },
      where: { id: workId },
    });

    return {
      aboutId: work.personId,
      after: { trainingId: work.trainingId, until, why: excusedWhy },
      before: { until: work.excusedUntil?.toISOString() ?? null, why: work.excusedWhy },
      output: { workId },
    };
  },
  tool: false,
});
