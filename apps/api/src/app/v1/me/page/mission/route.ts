import { withApiErrorBoundary } from "@/lib/api-handler";
import { ownPageRefusal } from "@/lib/people/own-page-response";
import { getPageMission } from "@zoonk/core/people/mission/get-page-mission";
import { NextResponse } from "next/server";

async function getMission() {
  const result = await getPageMission();

  return result.status === "ready"
    ? NextResponse.json({ pageMission: result.pageMission })
    : ownPageRefusal(result);
}

export const GET = withApiErrorBoundary("/v1/me/page/mission", getMission);
