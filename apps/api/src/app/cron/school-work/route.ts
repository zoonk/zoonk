import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { schoolAsksWorkflow } from "@/workflows/schools/school-asks-workflow";
import { schoolMessagesWorkflow } from "@/workflows/schools/school-messages-workflow";
import { hasDueMessages } from "@zoonk/core/schools/messages/run-due-messages";
import { hasHelpersToTell } from "@zoonk/core/schools/safety/tell-helpers";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public URL. Each
 * minute it finds whom to tell next: the next person after a school's minutes ran out, a message nobody
 * opened, and whatever a failed start left waiting. Nothing starts when nobody waits.
 */
async function startWhatIsDue(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const now = new Date();
  const [asks, messages] = await Promise.all([hasHelpersToTell(now), hasDueMessages(now)]);

  await Promise.all([
    asks && start(schoolAsksWorkflow, []),
    messages && start(schoolMessagesWorkflow, []),
  ]);

  return NextResponse.json({ asks, messages }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/cron/school-work", startWhatIsDue);
