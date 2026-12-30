import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { serializeAllowance } from "./allowance-response";
import { learnResponseSchema } from "./openapi/schemas/learn";

export function serializeLearn(learn: GoalLearnView) {
  return learnResponseSchema.parse({ ...learn, allowance: serializeAllowance(learn.allowance) });
}
