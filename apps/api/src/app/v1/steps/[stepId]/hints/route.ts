import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { stepPathParamsSchema } from "@/lib/openapi/schemas/steps";
import { readBody, readPathParams } from "@/lib/request-input";
import { activityHintInputSchema } from "@zoonk/core/library/activities/hints/activity-hint-contract";
import { hintActivityStep } from "@zoonk/core/library/activities/hints/hint-activity-step";
import { type NextRequest, NextResponse } from "next/server";

async function createActivityHint(
  request: NextRequest,
  context: RouteContext<"/v1/steps/[stepId]/hints">,
) {
  const [body, path] = await Promise.all([
    readBody(request, activityHintInputSchema),
    readPathParams(context, stepPathParamsSchema),
  ]);

  const result = await hintActivityStep({ input: body, stepId: path.stepId });

  switch (result.status) {
    case "unauthorized":
      return errors.unauthorized();
    case "notFound":
      return errors.notFound();
    case "invalid":
      return errors.unprocessableEntity("That screen or work can't get a hint");
    case "alreadyAsked":
      return errors.conflict("That request already asked for a hint");
    case "unavailable":
      return errors.serviceUnavailable("No hint could be written for that work");
    case "limitReached":
    case "signUpRequired":
    case "slowDown":
      return usageDecisionError(result);
    case "hinted":
      return NextResponse.json({ focus: result.focus, text: result.text });
    default:
      return result satisfies never;
  }
}

export const POST = withApiErrorBoundary("/v1/steps/[stepId]/hints", createActivityHint);
