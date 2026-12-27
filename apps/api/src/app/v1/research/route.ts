import { accessError, createErrorResponse, errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { usageDecisionError } from "@/lib/lesson-player-errors";
import { createResearchRequestSchema } from "@/lib/openapi/schemas/research-sources";
import { readBody } from "@/lib/request-input";
import { startResearch } from "@/lib/research";
import { readClientRunStatus } from "@/workflows/_shared/run-activity";
import { startResearchUploadAnswer } from "@/workflows/research/answer-research-upload-workflow";
import { isRefusedUsage } from "@zoonk/core/entitlements/contract";
import { claimNewAttempt } from "@zoonk/core/goals/claim-new-attempt";
import { answerGoalUploadRequest } from "@zoonk/core/library/sources/goal-upload-request";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type NextRequest, NextResponse } from "next/server";
import { getRun } from "workflow/api";

const RESTARTABLE_STATUSES = new Set(["cancelled", "failed"]);

function researchResponse({
  onboardingMissions,
  runId,
  status,
}: {
  onboardingMissions: OnboardingMissionsView | null;
  runId: string;
  status: string;
}) {
  return NextResponse.json(
    { id: runId, onboardingMissions, result: null, status },
    { headers: { Location: `/v1/research/${runId}` }, status: 202 },
  );
}

async function findFollowableRun(runId: string | null) {
  if (!runId) {
    return null;
  }

  const status = await readClientRunStatus(runId);
  return !status || RESTARTABLE_STATUSES.has(status) ? null : { runId, status };
}

async function createResearch(request: NextRequest) {
  const parsed = await readBody(request, createResearchRequestSchema);

  const access = await answerGoalUploadRequest(parsed);

  if (access.status === "unauthorized" || access.status === "notFound") {
    return accessError(access.status, "Goal or source not found");
  }

  if (access.status === "noUploadRequest") {
    return errors.conflict("This goal has no upload request to answer");
  }

  if (access.status === "alreadyAnswered") {
    return createErrorResponse({
      code: "UPLOAD_ALREADY_READ",
      message: "Research already read these uploads; add a different document",
      status: httpStatus.conflict,
    });
  }

  if (access.status === "unreadable") {
    return createErrorResponse({
      code: "UPLOAD_UNREADABLE",
      message: "None of the uploads have readable text",
      status: httpStatus.unprocessableEntity,
    });
  }

  const followed =
    access.sourceIds.length === 0 ? await findFollowableRun(access.researchRunId) : null;

  const { onboardingMissions } = access;

  if (followed) {
    return researchResponse({ ...followed, onboardingMissions });
  }

  if (access.sourceIds.length === 0 && access.researchRunId) {
    const claim = await claimNewAttempt({
      failure: access.researchRunId,
      goalId: access.goalId,
      work: "research",
    });

    if (isRefusedUsage(claim)) {
      return usageDecisionError(claim);
    }

    if (claim.status === "unauthorized") {
      return accessError(claim.status);
    }
  }

  const runId = access.pendingUploadAnswer
    ? await startResearchUploadAnswer(access.pendingUploadAnswer)
    : await startResearch({ goalId: access.goalId, sourceIds: access.sourceIds });

  return researchResponse({ onboardingMissions, runId, status: await getRun(runId).status });
}

export const POST = withApiErrorBoundary("/v1/research", createResearch);
