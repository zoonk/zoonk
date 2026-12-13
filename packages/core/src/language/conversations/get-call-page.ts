import "server-only";
import { getSession } from "../../users/get-session";
import { tagViewGoalReads } from "../../view-models/_utils/resolve-view-goal";
import { resolveCallPage } from "./_utils/resolve-call-page";
import { type CallSource } from "./call-page-contract";

export async function getCallPage(source: CallSource) {
  "use cache: private";
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  if (source.kind === "checkpoint") {
    return { status: "notFound" as const };
  }

  tagViewGoalReads(session.user.id);
  const found = await resolveCallPage({ source, userId: session.user.id });
  return found ? { page: found.page, status: "ready" as const } : { status: "notFound" as const };
}
