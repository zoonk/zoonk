import { accessError, errors, httpStatus, quietServerError } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { plusRequiredError, usageDecisionError } from "@/lib/lesson-player-errors";
import { readBody, readQueryParams } from "@/lib/request-input";
import { skillTestResponse } from "@/lib/skill-test-response";
import { startTestBank } from "@/workflows/goals/start-test-bank";
import { listSkillTests } from "@zoonk/core/skill-tests/levels";
import {
  skillTestQuerySchema,
  skillTestStartSchema,
} from "@zoonk/core/skill-tests/skill-test-contract";
import { startSkillTest } from "@zoonk/core/skill-tests/start";
import { NextResponse } from "next/server";

async function list(request: Request) {
  const result = await listSkillTests(readQueryParams(request, skillTestQuerySchema));

  return result
    ? NextResponse.json(result, { headers: { "Cache-Control": "no-store" } })
    : accessError("unauthorized");
}

async function start(request: Request) {
  const opened = await startSkillTest(await readBody(request, skillTestStartSchema));

  if (opened.status === "notFound" || opened.status === "unauthorized") {
    return accessError(opened.status);
  }

  switch (opened.status) {
    case "refused":
      return usageDecisionError(opened.decision);
    case "plusRequired":
      return plusRequiredError();
    case "passed":
      return errors.conflict("This test is already passed");
    case "retryLater":
      return errors.conflict("The waiting period has not ended");
    case "paused":
      return quietServerError(errors.serviceUnavailable("Calls are paused"));
    case "ready":
      return skillTestResponse(opened.id);
    case "write": {
      const generationId = await startTestBank(opened.request, opened.userId);

      return NextResponse.json(
        { generationId, status: "generating" },
        {
          headers: { Location: `/v1/generations/${encodeURIComponent(generationId)}` },
          status: httpStatus.accepted,
        },
      );
    }
    default:
      throw new Error("Unknown skill test status");
  }
}
export const GET = withApiErrorBoundary("/v1/skill-tests", list);
export const POST = withApiErrorBoundary("/v1/skill-tests", start);
