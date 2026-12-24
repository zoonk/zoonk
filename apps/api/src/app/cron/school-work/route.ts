import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { schoolAsksWorkflow } from "@/workflows/schools/school-asks-workflow";
import { schoolMessagesWorkflow } from "@/workflows/schools/school-messages-workflow";
import { schoolTriesWorkflow } from "@/workflows/schools/school-tries-workflow";
import { schoolWritingWorkflow } from "@/workflows/schools/school-writing-workflow";
import { hasDueMessages } from "@zoonk/core/schools/messages/run-due-messages";
import { hasHelpersToTell } from "@zoonk/core/schools/safety/tell-helpers";
import { hasTriesToCount } from "@zoonk/core/schools/tests/count-try";
import { hasWritingToRead } from "@zoonk/core/schools/writing/read-writing";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public URL. Each
 * minute it finds whom to tell next (the next person after a school's minutes ran out, a message nobody
 * opened) and whatever a failed start left waiting, a text to read included. Nothing starts when nobody waits.
 */
async function startWhatIsDue(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const now = new Date();

  const [asks, messages, tries, writing] = await Promise.all([
    hasHelpersToTell(now),
    hasDueMessages(now),
    hasTriesToCount(now),
    hasWritingToRead(now),
  ]);

  await Promise.all([
    asks && start(schoolAsksWorkflow, []),
    messages && start(schoolMessagesWorkflow, []),
    tries && start(schoolTriesWorkflow, []),
    writing && start(schoolWritingWorkflow, []),
  ]);

  return NextResponse.json({ asks, messages, tries, writing }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/cron/school-work", startWhatIsDue);
