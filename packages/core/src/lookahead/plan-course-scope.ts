import { type Course, type Goal } from "@zoonk/db";
import { type CurriculumScope } from "../library/curriculum/curriculum-scope";
import { toSharedGoalName } from "../library/curriculum/shared-graph-prompt";
import { toGoalCandidateExams } from "../library/exams/candidate-exams";
import { type LearnerExamBlueprint } from "../library/exams/words/learner-exam";
import { toCourseReaders } from "../library/private-to";

export const PLAN_COURSE_SCOPE_SELECT = {
  columns: {
    audience: true,
    id: true,
    language: true,
    organizationId: true,
    targetLanguage: true,
    userId: true,
    visibility: true,
  },
} as const;

type NeedCourse = Pick<
  Course,
  "id" | "language" | "organizationId" | "targetLanguage" | "userId" | "visibility"
> &
  Partial<Pick<Course, "audience">>;

type ScopeGoal = Pick<Goal, "details" | "kind" | "targetLanguage"> & {
  examBlueprint: LearnerExamBlueprint | null;
};

/** Private courses preserve their owner; shared exam outlines use exam identity rather than learner wording. */
export function toPlanCourseScope({
  course,
  goal,
}: {
  course: NeedCourse;
  goal: ScopeGoal;
}): CurriculumScope {
  const { ownerId, teamId } = toCourseReaders(course);

  const exams = ownerId
    ? []
    : toGoalCandidateExams({ blueprint: goal.examBlueprint, kind: goal.kind });

  return {
    ...(course.audience && { audience: course.audience }),
    exams,
    generalGoal: ownerId ? null : toSharedGoalName({ exams, goal, language: course.language }),
    language: course.language,
    ownerId,
    targetLanguage: course.targetLanguage ?? goal.targetLanguage,
    teamId,
  };
}
