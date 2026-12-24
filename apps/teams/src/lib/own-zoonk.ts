import { MAIN_URL } from "@zoonk/utils/url";

/** It signs them in there first: this address has a session of its own. */
export const OWN_ZOONK_URL = new URL("/login?next=%2Ftoday", MAIN_URL).toString();

export function toOwnZoonk(ownZoonkUrl: string, path: string): string {
  const url = new URL(ownZoonkUrl);
  url.searchParams.set("next", path);
  return url.toString();
}

export function getOwnCoursePath({
  chapterId,
  courseId,
}: {
  chapterId: string | null;
  courseId: string;
}): string {
  return `/start/course/${courseId}${chapterId ? `?chapter=${chapterId}` : ""}`;
}

export function getOwnGoalPath(goal: string): string {
  return `/start?goal=${encodeURIComponent(goal)}`;
}
