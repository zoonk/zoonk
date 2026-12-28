import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageRefusal } from "@/lib/people/own-page-response";
import { skipPageMission } from "@zoonk/core/people/mission/skip-page-mission";

async function skip() {
  const { status } = await skipPageMission();
  return status === "ready" ? new Response(null, { status: 204 }) : ownPageRefusal({ status });
}

export const POST = withApiErrorBoundary("/v1/me/page/mission/skips", skip);
