import "server-only";
import { getLearnerSession } from "../../users/get-session";
import { tagViewGoalReads } from "../../view-models/_utils/resolve-view-goal";
import { resolveCallPage } from "./_utils/resolve-call-page";
import { scopeCall } from "./_utils/site-call";
import { type CallSource } from "./call-page-contract";

export async function getCallPage(input: CallSource) {
  "use cache: private";
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  const source = await scopeCall({
    organizationId: session.site?.organizationId,
    source: input,
    userId: session.user.id,
  });

  if (!source || source.kind === "checkpoint") {
    return { status: "notFound" as const };
  }

  tagViewGoalReads(session.user.id);
  const found = await resolveCallPage({ source, userId: session.user.id });
  return found ? { page: found.page, status: "ready" as const } : { status: "notFound" as const };
}
