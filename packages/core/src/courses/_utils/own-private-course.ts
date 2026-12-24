import { type Filter, and } from "@zoonk/db";

export function getOwnPrivateCourseWhere(userId: string): Filter<"Course"> {
  return (course) =>
    and(course.organizationId.isNull(), course.userId.eq(userId), course.visibility.eq("private"));
}
