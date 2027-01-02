import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { refuse } from "../access/teams-answer";
import { findPayer, requestCheck } from "../writing/request-writing";
import { lockKeptCourse } from "./lock-training";

/** For a course nobody could look at since its rules or its lessons changed. */
export const checkCourse = defineTeamsChange({
  input: z.strictObject({ trainingId: uuidSchema() }),
  // copied-on-purpose: each says for itself who may ask, what it takes and what it answers.
  name: "checkCourse",
  needs: "writes",
  output: z.object({}),
  reach: "company",
  run: async ({ actor: { organizationId, userId }, now, tx }, { trainingId }) => {
    const { edition } = await lockKeptCourse(tx, { organizationId, trainingId });

    const payer = await findPayer(tx, { now, organizationId, trainingId });
    const { courseId } = edition;
    const asked = await requestCheck(tx, { courseId, now, payer, trainingId, userId });

    return asked.status === "owed"
      ? { aboutId: trainingId, after: { again: true }, before: null, output: {} }
      : refuse(asked.status);
  },
  tool: false,
});
