import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startOnce } from "@/workflows/_shared/run-token";
import { schoolAsksWorkflow } from "@/workflows/schools/school-asks-workflow";
import { schoolContentWorkflow } from "@/workflows/schools/school-content-workflow";
import { schoolMessagesWorkflow } from "@/workflows/schools/school-messages-workflow";
import { schoolTriesWorkflow } from "@/workflows/schools/school-tries-workflow";
import { schoolWritingWorkflow } from "@/workflows/schools/school-writing-workflow";
import { hasWordsToWatch } from "@zoonk/core/schools/ai/watch-words";
import { hasContentToWrite } from "@zoonk/core/schools/content/take-content-work";
import { hasDueMessages } from "@zoonk/core/schools/messages/run-due-messages";
import { hasHelpersToTell } from "@zoonk/core/schools/safety/tell-helpers";
import { hasTriesToCount } from "@zoonk/core/schools/tests/count-try";
import { hasWritingToRead } from "@zoonk/core/schools/writing/read-writing";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public URL. Each
 * minute it finds whom to tell next (the next person after a school's minutes ran out, a message nobody
 * opened), whatever a failed start left waiting, a text to read and words to look at included, and the
 * content schools need written. Nothing starts when nobody waits.
 */
async function startWhatIsDue(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const now = new Date();

  const [asks, content, messages, tries, texts, words] = await Promise.all([
    hasHelpersToTell(now),
    hasContentToWrite(now),
    hasDueMessages(now),
    hasTriesToCount(now),
    hasWritingToRead(now),
    hasWordsToWatch(now),
  ]);

  const writing = texts || words;

  await Promise.all([
    asks && start(schoolAsksWorkflow, []),
    content && startOnce(schoolContentWorkflow, [], "school-content"),
    messages && start(schoolMessagesWorkflow, []),
    tries && start(schoolTriesWorkflow, []),
    writing && start(schoolWritingWorkflow, []),
  ]);

  return NextResponse.json(
    { asks, content, messages, tries, writing },
    { status: httpStatus.accepted },
  );
}

export const POST = withApiErrorBoundary("/cron/school-work", startWhatIsDue);
