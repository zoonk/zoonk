export function getPreparationToken(
  { goalId, lessonsAskedAt }: { goalId: string; lessonsAskedAt: number | null },
  courseId?: string,
): string {
  const token = `goal-preparation:${goalId}:${lessonsAskedAt}`;
  return courseId ? `${token}:${courseId}` : token;
}

export function getCourseOutlineToken(courseId: string): string {
  return `course-outline:${courseId}`;
}

export const WRITTEN_AHEAD = { ahead: true } as const;
