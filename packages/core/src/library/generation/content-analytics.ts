import { type SpentOn } from "@zoonk/ai/provenance/ai-generation-event";
import { type CurriculumAnalytics } from "../curriculum/curriculum-scope";
import { type PrivateScope, isPrivateScope } from "../private-to";

/** Steps run in the workflow runtime's request, so they can't read the client that started the work. */
export type ContentAnalytics = {
  distinctId?: string;
  goalId?: string;
  holdId?: string;
  /** The school whose plan has it written. */
  schoolId?: string;
  spentOn?: SpentOn;
  /** The `ContentWriting` it's part of. */
  writingId?: string;
};

export function toContentAnalytics({
  analytics,
  scope,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  scope: PrivateScope;
  workflowRunId: string;
}): NonNullable<CurriculumAnalytics> {
  return {
    ...analytics,
    contentScope: isPrivateScope(scope) ? "personal" : "shared",
    traceId: workflowRunId,
  };
}

export function hasPrivateSkills(skills: readonly PrivateScope[]): boolean {
  return skills.some((skill) => isPrivateScope(skill));
}
