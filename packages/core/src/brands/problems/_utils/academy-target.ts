import { type TransactionClient, prisma } from "@zoonk/db";
import { LISTED_COURSE } from "../../academy/listed-course";
import { type AnswerTarget } from "../brand-request-contract";
import { ANSWERED_PROBLEM } from "./answered-problem";

/**
 * A problem that a course on the company's page solves is answered by that course, so whoever starts
 * it, from the page or by typing what they need, starts its one writer. Once the company takes the
 * course off its page, the problem gets an answer of its own.
 */
export async function toWrittenTarget(
  target: AnswerTarget,
  db: TransactionClient = prisma,
): Promise<AnswerTarget> {
  const course =
    target.kind === "problem"
      ? await db.academyCourse.findFirst({
          select: { courseId: true },
          where: {
            AND: [
              LISTED_COURSE,
              { course: { brandProblems: { some: { ...ANSWERED_PROBLEM, id: target.id } } } },
            ],
          },
        })
      : null;

  return course ? { id: course.courseId, kind: "academy" } : target;
}
