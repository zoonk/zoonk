import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { startOnce } from "@/workflows/_shared/run-token";
import { schoolAsksWorkflow } from "@/workflows/schools/school-asks-workflow";
import { schoolContentWorkflow } from "@/workflows/schools/school-content-workflow";
import { schoolForgetWorkflow } from "@/workflows/schools/school-forget-workflow";
import { schoolMessagesWorkflow } from "@/workflows/schools/school-messages-workflow";
import { schoolResultsWorkflow } from "@/workflows/schools/school-results-workflow";
import { schoolRoundsWorkflow } from "@/workflows/schools/school-rounds-workflow";
import { schoolWritingWorkflow } from "@/workflows/schools/school-writing-workflow";
import { hasWordsToWatch } from "@zoonk/core/schools/ai/watch-words";
import { hasContentToWrite } from "@zoonk/core/schools/content/take-content-work";
import { hasChildrenToForget } from "@zoonk/core/schools/data/forget-child";
import { hasDueMessages } from "@zoonk/core/schools/messages/run-due-messages";
import { hasResultsToTally } from "@zoonk/core/schools/results/tally-results";
import { hasRoundsToFollow } from "@zoonk/core/schools/rounds/follow-round";
import { hasHelpersToTell } from "@zoonk/core/schools/safety/tell-helpers";
import { hasWritingToRead } from "@zoonk/core/schools/writing/read-writing";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public URL. Each
 * minute it finds whom to tell next (the next person after a school's minutes ran out, a message nobody
 * opened), whatever a failed start left waiting, a text to read and words to look at included, a student's
 * records whose deletion died halfway, a test many classes take whose copies have to match it, results to
 * count again, and the content schools need written. Nothing starts when nobody waits.
 */
async function startWhatIsDue(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const now = new Date();

  const [asks, content, forgetting, messages, results, rounds, texts, words] = await Promise.all([
    hasHelpersToTell(now),
    hasContentToWrite(now),
    hasChildrenToForget(now),
    hasDueMessages(now),
    hasResultsToTally(now),
    hasRoundsToFollow(now),
    hasWritingToRead(now),
    hasWordsToWatch(now),
  ]);

  const writing = texts || words;

  await Promise.all([
    asks && start(schoolAsksWorkflow, []),
    content && startOnce(schoolContentWorkflow, [], "school-content"),
    forgetting && start(schoolForgetWorkflow, []),
    messages && start(schoolMessagesWorkflow, []),
    rounds && start(schoolRoundsWorkflow, []),
    results && start(schoolResultsWorkflow, []),
    writing && start(schoolWritingWorkflow, []),
  ]);

  return NextResponse.json(
    { asks, content, forgetting, messages, results, rounds, writing },
    { status: httpStatus.accepted },
  );
}

export const POST = withApiErrorBoundary("/cron/school-work", startWhatIsDue);
