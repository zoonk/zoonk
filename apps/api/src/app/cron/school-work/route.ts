import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { schoolAsksWorkflow } from "@/workflows/schools/school-asks-workflow";
import { hasHelpersToTell } from "@zoonk/core/schools/safety/tell-helpers";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public URL. The
 * next person is told when a school's minutes run out, and so is anyone a failed start left waiting.
 */
async function tellWhoIsDue(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const isDue = await hasHelpersToTell(new Date());

  if (isDue) {
    await start(schoolAsksWorkflow, []);
  }

  return NextResponse.json({ started: isDue }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/cron/school-asks", tellWhoIsDue);
