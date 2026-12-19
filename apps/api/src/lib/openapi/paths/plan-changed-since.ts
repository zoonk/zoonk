import { planChangedSinceSchema } from "@zoonk/core/plans/plan-changed-since-contract";
import { goalPathParamsSchema } from "../schemas/paths";
import { planChangedSinceQuerySchema } from "../schemas/plan-changed-since";
import { authenticatedResourceErrors, jsonResponse } from "../schemas/responses";

export const planChangedSincePaths = {
  "/goals/{goalId}/plan/changed-since": {
    get: {
      description:
        "Whether the plan (`watch=plan`) or Today (`watch=today`) changed since the client read it, for a screen waiting on lessons being written: ask every few seconds and read the plan (`GET /goals/{goalId}/plan`) or Today (`GET /today`) again only when it answers `changed`. Asking costs a few small reads, where reading the plan or Today again costs a few hundred.",
      operationId: "getPlanChangedSince",
      requestParams: { path: goalPathParamsSchema, query: planChangedSinceQuerySchema },
      responses: {
        "200": jsonResponse(planChangedSinceSchema, "Whether it changed"),
        ...authenticatedResourceErrors,
      },
      summary: "Check whether a plan changed since a read",
    },
  },
};
