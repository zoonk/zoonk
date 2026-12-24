import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { notThere, refuse } from "../access/teams-answer";
import { findPayer, requestCheck } from "../writing/request-writing";
import { lockTraining } from "./lock-training";

/** For a course nobody could look at since its rules or its lessons changed. */
export const checkCourse = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "checkCourse",
  needs: "writes",
  output: z.object({}),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, { trainingId }) => {
    const training = await lockTraining(tx, { organizationId, trainingId });
    const [edition] = training?.editions ?? [];

    if (!training || !edition || training.state === "retired") {
      return notThere();
    }

    const payer = await findPayer(tx, { now, organizationId, trainingId });
    const { courseId } = edition;
    const asked = await requestCheck(tx, { courseId, now, payer, trainingId, userId });

    return asked.status === "owed"
      ? { aboutId: trainingId, after: { again: true }, before: null, output: {} }
      : refuse(asked.status);
  },
  tool: false,
});
