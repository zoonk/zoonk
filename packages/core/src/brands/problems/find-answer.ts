import "server-only";
import { prisma } from "@zoonk/db";
import { ANSWERED_PROBLEM } from "./_utils/answered-problem";
import { type AnswerCourse, readAnswerCourse } from "./answer-course";
import { type AnswerTarget } from "./brand-request-contract";

/** Internal workflow bridge: what a course its company asked for answers. */
export async function findCourseTarget(courseId: string): Promise<AnswerTarget | null> {
  const course = await prisma.course.findUnique({
    include: {
      academyCourse: { select: { courseId: true } },
      brandProblems: { select: { id: true }, take: 1, where: ANSWERED_PROBLEM },
    },
    where: { id: courseId },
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
  const goal = await prisma.goal.findUnique({
    select: {
      brandOpeningId: true,
      brandProblemId: true,
      language: true,
      onboardingDraftId: true,
      organizationId: true,
      primaryCourse: {
        select: {
          academyCourse: { select: { courseId: true } },
          id: true,
          userId: true,
          visibility: true,
        },
      },
    },
    where: { id: goalId },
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
