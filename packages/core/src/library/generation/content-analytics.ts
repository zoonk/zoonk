import { type CurriculumAnalytics } from "../curriculum/curriculum-scope";

/** Steps run in the workflow runtime's request, so they can't read the client that started the work. */
export type ContentAnalytics = { distinctId?: string; goalId?: string; holdId?: string };

export function toContentAnalytics({
  analytics,
  scope,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  scope: { ownerId: string | null };
  workflowRunId: string;
}): NonNullable<CurriculumAnalytics> {
  return {
    ...analytics,
    contentScope: scope.ownerId ? "personal" : "shared",
    traceId: workflowRunId,
  };
}

export function hasPrivateSkills(skills: readonly { ownerId: string | null }[]): boolean {
  return skills.some((skill) => skill.ownerId !== null);
}
