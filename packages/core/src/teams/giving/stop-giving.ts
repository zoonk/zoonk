import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { type GivenTo } from "./_utils/give-contract";
import { checkTargets } from "./_utils/reach-people";
import { giveOut } from "./give-out";

/** Nobody new gets it, it leaves whoever hasn't started, and what somebody started they finish. */
export const stopGiving = defineTeamsChange({
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "stopGiving",
  needs: "leads",
  output: z.object({ assignmentId: uuidSchema() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { assignmentId }) => {
    const [assignment, targets] = await Promise.all([
      db.teamsAssignment.findFirst({
        include: { _count: { select: { targets: true } }, training: true },
        where: { id: assignmentId, stoppedAt: null },
      }),
      db.teamsAssignmentTarget.findMany({ where: { assignmentId } }),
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

    // It's also for a team this person doesn't lead, whose rows never reach them.
    // oxlint-disable-next-line no-underscore-dangle -- Prisma's own name for a count.
    if (assignment._count.targets > targets.length) {
      return refuse("alsoSomebodyElses");
    }

    await db.teamsAssignment.updateMany({ data: { stoppedAt: now }, where: { id: assignmentId } });

    const { organizationId, userId } = actor;
    await giveOut(tx, { assignmentId, now, organizationId, userId });

    return {
      aboutId: assignmentId,
      after: { stopped: true },
      before: { title: assignment.training?.title ?? assignment.words },
      output: { assignmentId },
    };
  },
  tool: false,
});
