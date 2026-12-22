"use server";

import { type CourseAsk, requestCourse } from "@zoonk/core/brands/problems/request-course";

export async function requestCourseAction(ask: CourseAsk) {
  return requestCourse({ ask });
}
