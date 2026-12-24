import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { schoolWritingWorkflow } from "@/workflows/schools/school-writing-workflow";
import { hasWritingToRead } from "@zoonk/core/schools/writing/read-writing";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public URL. It
 * reads what a failed start or a run that died left waiting.
 */
async function readWhatIsDue(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const isDue = await hasWritingToRead(new Date());

  if (isDue) {
    await start(schoolWritingWorkflow, []);
  }

  return NextResponse.json({ started: isDue }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/cron/school-writing", readWhatIsDue);
