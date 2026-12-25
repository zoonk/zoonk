import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { type TeamsActor, holdsNeed } from "../access/teams-actor";
import { notThere } from "../access/teams-answer";
import { getKeeperDay } from "../trainings/change-training";

export function maySayStillRight(
  actor: Pick<TeamsActor, "leads" | "personId" | "role">,
  { keeperId }: { keeperId: string | null },
): boolean {
  return actor.personId === keeperId || holdsNeed(actor, "runs");
}

export const sayStillRight = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "sayStillRight",
  needs: "works",
  output: z.object({ askAgainOn: z.date() }),
  reach: "company",
  run: async ({ actor, db, now }, { trainingId }) => {
    const training = await db.teamsTraining.findFirst({ where: { id: trainingId } });

    if (training?.state !== "ready" || !maySayStillRight(actor, training)) {
      return notThere();
    }

    const askAgainOn = getKeeperDay(now);

    await db.teamsTraining.updateMany({
      data: { askKeeperOn: askAgainOn },
      where: { id: trainingId },
    });

    return {
      aboutId: trainingId,
      after: { stillRight: true },
      before: null,
      output: { askAgainOn },
    };
  },
  tool: false,
});
