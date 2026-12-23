import { errors, httpStatus } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { teamMessagesWorkflow } from "@/workflows/teams/team-messages-workflow";
import { listDueMessages } from "@zoonk/core/teams/messages/send-messages";
import { chunk } from "@zoonk/utils/chunk";
import { NextResponse } from "next/server";
import { start } from "workflow/api";

const MESSAGES_PER_RUN = 250;

/**
 * Only Vercel's scheduler can call this: its schedule trigger in `vercel.json` gives it no public URL. Each
 * message is taken once, so a run that overlaps another sends nothing twice.
 */
async function startTeamMessages(request: Request) {
  if (!request.headers.get("ce-id")) {
    return errors.badRequest("Not a scheduled run");
  }

  const due = await listDueMessages(new Date());

  await Promise.all(
    chunk(due, MESSAGES_PER_RUN).map((ids) => start(teamMessagesWorkflow, [{ ids }])),
  );

  return NextResponse.json({ due: due.length }, { status: httpStatus.accepted });
}

export const POST = withApiErrorBoundary("/cron/team-messages", startTeamMessages);
