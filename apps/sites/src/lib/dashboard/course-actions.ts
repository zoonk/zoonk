"use server";

import { startTeamCourse } from "@zoonk/core/brands/courses/start-team-course";
import { type CourseAsk, requestCourse } from "@zoonk/core/brands/problems/request-course";

export async function requestCourseAction(ask: CourseAsk) {
  return requestCourse({ ask });
}

export async function startTeamCourseAction(input: { courseId: string; timeZone?: string }) {
  const started = await startTeamCourse({ courseId: input.courseId, timeZone: input.timeZone });

  return "goal" in started
    ? { needsConsent: started.needsConsent, status: started.status }
    : { status: started.status };
}
