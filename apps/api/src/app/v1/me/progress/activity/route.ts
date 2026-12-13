import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { serializeLearningActivity } from "@/lib/progress-serializers";
import { getLearningActivity } from "@zoonk/core/progress/get-learning-activity";
import { NextResponse } from "next/server";

async function getCurrentUserActivityRoute() {
  const activity = await getLearningActivity();

  if (!activity) {
    return errors.unauthorized();
  }

  return NextResponse.json({ activity: serializeLearningActivity(activity) });
}

export const GET = withApiErrorBoundary("/v1/me/progress/activity", getCurrentUserActivityRoute);
