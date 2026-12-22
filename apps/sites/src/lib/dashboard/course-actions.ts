"use server";

import { startTeamCourse } from "@zoonk/core/brands/courses/start-team-course";
import { type CourseAsk, requestCourse } from "@zoonk/core/brands/problems/request-course";
import { answerTimeZoneSchema } from "@zoonk/core/learner/contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export async function requestCourseAction(ask: Unchecked<CourseAsk>) {
  return requestCourse({ ask });
}

const startSchema = z.object({ courseId: uuidSchema(), timeZone: answerTimeZoneSchema });

export async function startTeamCourseAction(
  input: Unchecked<{ courseId: string; timeZone?: string }>,
) {
  const parsed = startSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "notFound" as const };
  }

  const started = await startTeamCourse(parsed.data);

  return "goal" in started
    ? { needsConsent: started.needsConsent, status: started.status }
    : { status: started.status };
}
