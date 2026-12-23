"use server";

import { type NewCoursePart, addCoursePart } from "@zoonk/core/brands/courses/add-course-part";
import { startTeamCourse } from "@zoonk/core/brands/courses/start-team-course";
import { type CourseAsk, requestCourse } from "@zoonk/core/brands/problems/request-course";
import { answerTimeZoneSchema } from "@zoonk/core/learner/contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { refresh } from "next/cache";
import { z } from "zod";

export async function requestCourseAction(ask: Unchecked<CourseAsk>) {
  return requestCourse({ ask });
}

/** Adds a lesson, a chapter or a course by hand, and says which lesson to open. */
export async function addPartAction(input: Unchecked<{ part: NewCoursePart; requestKey: string }>) {
  const answer = await addCoursePart({ input });

  if (answer.status === "published") {
    refresh();
  }

  return answer;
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
