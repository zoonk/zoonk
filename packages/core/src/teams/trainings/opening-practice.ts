import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { copyReady } from "../../practice/situations";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { isTested } from "../giving/_utils/is-tested";
import { finishWhoWaited } from "./finish-who-waited";
import { lockTraining } from "./lock-training";

const practiceSchema = z.union([
  z.strictObject({ situationId: uuidSchema() }),
  /** One of ours the company doesn't use yet. */
  z.strictObject({ readyId: z.string() }),
]);

async function findSituation(db: CompanyDb, practice: z.output<typeof practiceSchema>) {
  const situation =
    "readyId" in practice
      ? await copyReady(db, practice.readyId)
      : await db.teamsSituation.findFirst({ where: { id: practice.situationId } });

  if (!situation) {
    return notThere();
  }

  return situation.state === "ready" && isTested(situation) ? situation : refuse("notTested");
}

/**
 * Which practice a course starts with, or none. Whoever hasn't finished gets it as it is now. A law's course is all
 * of its lessons, so nothing opens one.
 */
export const setOpeningPractice = defineTeamsChange({
  input: z.strictObject({ practice: practiceSchema.nullable(), trainingId: uuidSchema() }),
  name: "setOpeningPractice",
  needs: "writes",
  output: z.object({ situationId: uuidSchema().nullable() }),
  reach: "company",
  run: async ({ actor, db, tx }, { practice, trainingId }) => {
    const { organizationId, userId } = actor;
    const training = await lockTraining(tx, { organizationId, trainingId });

    if (!training || training.state === "retired") {
      return notThere();
    }

    if (training.cardId) {
      return refuse("required");
    }

    const [before, after] = [
      training.situationId
        ? await db.teamsSituation.findFirst({ where: { id: training.situationId } })
        : null,
      practice && (await findSituation(db, practice)),
    ];

    const situationId = after?.id ?? null;
    await db.teamsTraining.updateMany({ data: { situationId }, where: { id: trainingId } });

    if (before && !after) {
      await finishWhoWaited(tx, { organizationId, userId });
    }

    return {
      aboutId: trainingId,
      after: { practice: after?.title ?? null },
      before: { practice: before?.title ?? null },
      output: { situationId },
    };
  },
  tool: false,
});
