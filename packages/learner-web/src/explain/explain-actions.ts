"use server";

import { getExplanation } from "@zoonk/core/view-models/explain/get-explanation";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { postAsLearner } from "../lib/api/learner-api";

export async function retryExplanationAction(goalId: Unchecked<string>): Promise<boolean> {
  if (!isUuid(goalId)) {
    return false;
  }

  const result = await getExplanation({ goalId });

  if (result.status !== "ready") {
    return false;
  }

  if (result.explanation.status !== "preparing") {
    return true;
  }

  const response = await postAsLearner({
    path: `/v1/goals/${encodeURIComponent(goalId)}/generations`,
  });

  return response.ok;
}
