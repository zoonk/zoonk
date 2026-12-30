"use server";

import { type NewCoursePart, addCoursePart } from "@zoonk/core/brands/courses/add-course-part";
import {
  type TeamCourseAsk,
  requestTeamCourse,
} from "@zoonk/core/brands/courses/request-team-course";
import { startTeamCourse } from "@zoonk/core/brands/courses/start-team-course";
import { answerTimeZoneSchema } from "@zoonk/core/learner/contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { redirect } from "next/navigation";
import { z } from "zod";
import { showChange } from "./show-change";

export async function requestTeamCourseAction(ask: Unchecked<TeamCourseAsk>) {
  const answer = await requestTeamCourse({ ask });

  if (answer.status === "ready") {
    showChange();
  }

  return answer;
}

/** Adds a lesson, a chapter or a course by hand, and says which lesson to open. */
export async function addPartAction(input: Unchecked<{ part: NewCoursePart; requestKey: string }>) {
  const answer = await addCoursePart({ input });

  if (answer.status === "published") {
    showChange();
  }

  return answer;
}

/** zoonk.com says once what the company sees of its learners, then sends them back here. */
const CONSENT_THEN_TODAY = "/api/site-login?next=%2Ftoday";

const startSchema = z.object({ courseId: uuidSchema(), timeZone: answerTimeZoneSchema });

export async function startTeamCourseAction(
  input: Unchecked<{ courseId: string; timeZone?: string }>,
) {
  const parsed = startSchema.safeParse(input);

  if (!parsed.success) {
    return { isReady: false, status: "notFound" as const };
  }

  const started = await startTeamCourse(parsed.data);

  if ("goal" in started && started.needsConsent) {
    redirect(CONSENT_THEN_TODAY);
  }

  return { isReady: "goal" in started, status: started.status };
}
