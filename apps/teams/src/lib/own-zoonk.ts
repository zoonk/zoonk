/** A page of their own Zoonk, which signs them in there first: this address has a session of its own. */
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
