import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { giveMissing } from "../work/give-missing";
import { nameSome, readGiving } from "./_utils/read-giving";
import { countTargets, giveOut } from "./give-out";

/** Nobody new gets it, it leaves whoever hasn't started, and what somebody started they finish. */
export const stopGiving = defineTeamsChange({
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "stopGiving",
  needs: "leads",
  output: z.object({ assignmentId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { assignmentId }) => {
    const { organizationId, userId } = actor;
    const giving = await readGiving({ actor, db, tx }, assignmentId);
    const before = { title: giving.title, to: nameSome(giving.to) };
    const output = { assignmentId };

    if (giving.stoppedAt) {
      return { aboutId: assignmentId, after: null, before, output };
    }

    await db.teamsAssignment.updateMany({ data: { stoppedAt: now }, where: { id: assignmentId } });
    await giveOut(tx, { assignmentId, now, organizationId, userId });

    return { aboutId: assignmentId, after: { stopped: true }, before, output };
  },
  tool: false,
});

/** Takes back from one person what was given to them by name. Whoever else has it keeps it. */
export const takeBack = defineTeamsChange({
  input: z.strictObject({ workId: uuidSchema() }),
  name: "takeBack",
  needs: "leads",
  output: z.object({
    /** They started it, or something else gives it to them too. */
    stillHasIt: z.boolean(),
  }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { workId }) => {
    const work = await db.teamsWork.findFirst({
      include: {
        assignment: true,
        person: { select: { name: true } },
        situation: { select: { title: true } },
        training: { select: { title: true } },
      },
      where: { doneOn: null, id: workId },
    });

    if (!work) {
      return notThere();
    }

    const { organizationId } = actor;
    const { assignment, assignmentId, personId } = work;

    if (assignment.pathId) {
      return refuse("partOfMonth");
    }

    const { count } = await db.teamsAssignmentTarget.deleteMany({
      where: { assignmentId, personId },
    });

    if (count === 0) {
      return refuse("notByName");
    }

    // With nobody left, it's over, or it would be something given to no one.
    if ((await countTargets(tx, { assignmentId, organizationId })) === 0) {
      await db.teamsAssignment.updateMany({
        data: { stoppedAt: now },
        where: { id: assignmentId },
      });
    }

    await giveMissing(tx, { now, organizationId, personIds: [personId] });

    const left = await db.teamsWork.count({ where: { doneOn: null, id: workId } });

    return {
      aboutId: personId,
      after: { stopped: true },
      before: { title: work.training?.title ?? work.situation?.title ?? assignment.words },
      output: { stillHasIt: left > 0 },
    };
  },
  tool: false,
});
