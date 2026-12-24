import { type TransactionClient, prisma } from "@zoonk/db";
import { type AnswerTarget } from "../brand-request-contract";

/**
 * A problem that a course on the company's page solves is answered by that course, so whoever starts
 * it, from the page or by typing what they need, starts its one writer.
 */
export async function toWrittenTarget(
  target: AnswerTarget,
  db: TransactionClient = prisma,
): Promise<AnswerTarget> {
  const course =
    target.kind === "problem"
      ? await db.academyCourse.findFirst({
          select: { courseId: true },
          where: { course: { brandProblems: { some: { id: target.id } } } },
        })
      : null;

  return course ? { id: course.courseId, kind: "academy" } : target;
}
