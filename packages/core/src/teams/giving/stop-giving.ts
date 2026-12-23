import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { type GivenTo } from "./_utils/give-contract";
import { checkTargets } from "./_utils/reach-people";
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

    const [assignment, targets, allTargets] = await Promise.all([
      db.teamsAssignment.findFirst({ include: { training: true }, where: { id: assignmentId } }),
      db.teamsAssignmentTarget.findMany({ where: { assignmentId } }),
      countTargets(tx, { assignmentId, organizationId }),
    ]);

    if (!assignment) {
      return notThere();
    }

    const to: GivenTo = assignment.forEveryone
      ? { kind: "everyone" }
      : {
          groupIds: targets.flatMap(({ groupId }) => groupId ?? []),
          kind: "some",
          personIds: targets.flatMap(({ personId }) => personId ?? []),
        };

    await checkTargets({ actor, db }, to);

    // It's also for somebody this person doesn't lead, whose row never reaches them.
    if (allTargets > targets.length) {
      return refuse("alsoSomebodyElses");
    }

    const title = assignment.training?.title ?? assignment.words;
    const output = { assignmentId };

    if (assignment.stoppedAt) {
      return { aboutId: assignmentId, after: null, before: { title }, output };
    }

    await db.teamsAssignment.updateMany({ data: { stoppedAt: now }, where: { id: assignmentId } });

    await giveOut(tx, { assignmentId, now, organizationId, userId });

    return { aboutId: assignmentId, after: { stopped: true }, before: { title }, output };
  },
  tool: false,
});
