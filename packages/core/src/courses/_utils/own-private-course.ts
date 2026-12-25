import { type Filter } from "@zoonk/db";

export function getOwnPrivateCourseWhere(userId: string) {
  return {
    organizationId: { isNull: true },
    userId,
    visibility: "private",
  } satisfies Filter<"courses">;
}
