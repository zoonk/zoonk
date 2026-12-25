import { acceptedGeneration } from "@/lib/accepted-generation";
import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { goalSkillPathParamsSchema } from "@/lib/openapi/schemas/paths";
import { readPathParams } from "@/lib/request-input";
import { courseOutlineWorkflow } from "@/workflows/courses/course-outline-workflow";
import { requestSkillOutline } from "@zoonk/core/lookahead/skill-outline";
import { endSkillOutlineAsk } from "@zoonk/core/lookahead/skill-outline-ask";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

async function createOutlineGeneration(
  _request: Request,
  context: RouteContext<"/v1/goals/[goalId]/skills/[skillId]/outline/generations">,
) {
  const path = await readPathParams(context, goalSkillPathParamsSchema);

  const result = await requestSkillOutline(path);

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "notFound") {
    return errors.notFound();
  }

  if (result.status === "unavailable") {
    return errors.unprocessableEntity(
      "The plan has nothing left to write for this topic: it was studied, settled or left out",
    );
  }

  if (result.status === "refused") {
    return usageDecisionError(result.decision);
  }

  if (result.status === "ready") {
    return NextResponse.json({ generationId: null, status: "ready" });
  }

  if (result.status === "writing") {
    return acceptedGeneration(null, "writing");
  }

  const run = await start(courseOutlineWorkflow, [
    {
      ...result.need,
      analytics: result.analytics,
      ask: result.ask,
      forGuest: result.forGuest,
      waitedSkillId: path.skillId,
    },
  ]).catch(async (error: unknown) => {
    // A retry would otherwise read this ask as being written while no run writes it.
    await endSkillOutlineAsk(result.ask);
    throw error;
  });

  return acceptedGeneration(run.runId, "writing");
}

export const POST = withApiErrorBoundary(
  "/v1/goals/[goalId]/skills/[skillId]/outline/generations",
  createOutlineGeneration,
);
