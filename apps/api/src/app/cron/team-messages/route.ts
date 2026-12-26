import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startOnce } from "@/workflows/_shared/run-token";
import { teamMessagesWorkflow } from "@/workflows/teams/team-messages-workflow";
import { NextResponse } from "next/server";

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public
 * URL. Each message is taken once, so a run that overlaps another sends nothing twice.
 */
async function startTeamMessages(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const runId = await startOnce(teamMessagesWorkflow, [], "team-messages");
  return NextResponse.json({ runId }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/cron/team-messages", startTeamMessages);
