import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { serializeLearningActivity } from "@/lib/progress-serializers";
import {
  getCurrentUserActivity,
  getStudiedActivity,
} from "@zoonk/core/progress/get-learning-activity";
import { NextResponse } from "next/server";

async function getCurrentUserActivityRoute() {
  const [resource, legacy] = await Promise.all([getStudiedActivity(), getCurrentUserActivity()]);

  if (!resource) {
    return errors.unauthorized();
  }

  const { days, ...totals } = resource.activity;
  const previous = new Map(legacy?.activity.days.map((day) => [day.date.getTime(), day]));

  return NextResponse.json({
    activity: serializeLearningActivity({
      ...totals,
      days: days.map((day) => {
        const old = previous.get(day.date.getTime());

        return {
          lessonCompletions: old?.lessonCompletions ?? 0,
          timeSpentSeconds: old?.timeSpentSeconds ?? 0,
          ...day,
        };
      }),
    }),
  });
}

export const GET = withApiErrorBoundary("/v1/me/progress/activity", getCurrentUserActivityRoute);
