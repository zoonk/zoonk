import { withApiErrorBoundary } from "@/lib/api-handler";
import { studySessionError } from "@/lib/study-session-errors";
import { listCurrentUserMilestones } from "@zoonk/core/milestones/list-milestones";
import { serializeMilestone } from "@zoonk/core/sessions/completion-contract";
import { NextResponse } from "next/server";

async function listMilestones() {
  const result = await listCurrentUserMilestones();

  if (result.status !== "ready") {
    return studySessionError(result);
  }

  const { ceremony } = result.milestones;

  return NextResponse.json({
    ...result.milestones,
    ceremony: ceremony ? serializeMilestone(ceremony) : null,
  });
}

export const GET = withApiErrorBoundary("/v1/me/milestones", listMilestones);
