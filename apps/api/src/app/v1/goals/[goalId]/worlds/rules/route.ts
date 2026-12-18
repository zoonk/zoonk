import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { learnerAccessError } from "@/lib/learner-errors";
import { goalPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readBody, readPathParams } from "@/lib/request-input";
import { saveSituationRuleSchema } from "@zoonk/core/situations/contract";
import { saveSituationRule } from "@zoonk/core/situations/save-situation-rule";
import { NextResponse } from "next/server";

async function save(request: Request, context: RouteContext<"/v1/goals/[goalId]/worlds/rules">) {
  const [{ goalId }, input] = await Promise.all([
    readPathParams(context, goalPathParamsSchema),
    readBody(request, saveSituationRuleSchema),
  ]);

  const result = await saveSituationRule({ goalId, input });

  switch (result.status) {
    case "saved":
      return NextResponse.json(result.world);
    case "ignored":
      return new Response(null, { status: 204 });
    case "invalid":
      return errors.unprocessableEntity("The rule doesn't fit this situation");
    case "notFound":
    case "unauthorized":
      return learnerAccessError(result.status);
    default:
      return result satisfies never;
  }
}

export const POST = withApiErrorBoundary("/v1/goals/[goalId]/worlds/rules", save);
