import { pathChangeInputSchema } from "@zoonk/core/plans/path-plan-contract";
import { pathChangeDecisionInputSchema } from "@zoonk/core/plans/plan-decision-contract";
import { pathOnboardingDraftEditSchema } from "@zoonk/core/view-models/onboarding/onboarding-draft-edit-contract";
import { pathOnboardingAnswerInputSchema } from "@zoonk/core/view-models/onboarding/path-onboarding-contract";
import { type z } from "zod";
import { type ZodOpenApiOperationObject, type ZodOpenApiPathsObject } from "zod-openapi";

const pathRequestBodies = new Map<string, z.ZodType>([
  ["answerOnboardingQuestion", pathOnboardingAnswerInputSchema],
  ["createPlanChange", pathChangeInputSchema],
  ["decidePlanChange", pathChangeDecisionInputSchema],
  ["previewPlanChange", pathChangeInputSchema],
  ["reviseGoalUnderstanding", pathOnboardingDraftEditSchema],
]);

function publishPathRequest(operation: ZodOpenApiOperationObject): ZodOpenApiOperationObject {
  const schema = pathRequestBodies.get(operation.operationId ?? "");

  return schema
    ? { ...operation, requestBody: { content: { "application/json": { schema } }, required: true } }
    : operation;
}

// Native generators keep the existing request models while the screens using them migrate.
export function withPathRequestBodies(paths: ZodOpenApiPathsObject): ZodOpenApiPathsObject {
  return Object.fromEntries(
    Object.entries(paths).map(([path, item]) => [
      path,
      {
        ...item,
        ...(item.patch && { patch: publishPathRequest(item.patch) }),
        ...(item.post && { post: publishPathRequest(item.post) }),
      },
    ]),
  );
}
