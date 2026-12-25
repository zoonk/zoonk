import "server-only";
import { db } from "@zoonk/db";
import { ANSWERED_PROBLEM } from "./_utils/answered-problem";
import { type AnswerCourse, readAnswerCourse } from "./answer-course";
import { type AnswerTarget } from "./brand-request-contract";

/** Internal workflow bridge: what a course its company asked for answers. */
export async function findCourseTarget(courseId: string): Promise<AnswerTarget | null> {
  const course = await db.query.courses.findFirst({
    where: { id: courseId },
    with: {
      academyCourse: { columns: { courseId: true } },
      brandProblems: {
        columns: { id: true },
        limit: 1,
        orderBy: { id: "asc" },
        where: ANSWERED_PROBLEM,
      },
    },
  });

  if (course?.academyCourse) {
    return { id: courseId, kind: "academy" };
  }

  const [problem] = course?.brandProblems ?? [];

  if (problem) {
    return { id: problem.id, kind: "problem" };
  }

  return course?.visibility === "private" && course.organizationId
    ? { id: courseId, kind: "team" }
    : null;
}

/** Internal: the plan's goal was authorized. The answer a goal's course is, for its run to wait on. */
export async function findGoalAnswer(
  goalId: string,
): Promise<{ course: AnswerCourse; target: AnswerTarget } | null> {
  const goal = await db.query.goals.findFirst({
    columns: {
      brandOpeningId: true,
      brandProblemId: true,
      language: true,
      onboardingDraftId: true,
      organizationId: true,
    },
    where: { id: goalId },
    with: {
      primaryCourse: {
        columns: { id: true, userId: true, visibility: true },
        with: { academyCourse: { columns: { courseId: true } } },
      },
    },
  });

  const course = goal?.primaryCourse;
  const isTeams = course?.visibility === "private" && course.userId === null;

  const targets: (AnswerTarget | null)[] = [
    course?.academyCourse ? { id: course.id, kind: "academy" } : null,
    isTeams ? { id: course.id, kind: "team" } : null,
    goal?.brandOpeningId
      ? { id: goal.brandOpeningId, kind: "opening", language: goal.language }
      : null,
    goal?.brandProblemId ? { id: goal.brandProblemId, kind: "problem" } : null,
    goal?.organizationId && goal.onboardingDraftId
      ? { id: goal.onboardingDraftId, kind: "request" }
      : null,
  ];

  const target = targets.find((item) => item !== null);
  const answer = target && (await readAnswerCourse(target));

  return answer ? { course: answer, target } : null;
}
