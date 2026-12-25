import { type TransactionClient, db } from "@zoonk/db";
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
  client: TransactionClient = db,
): Promise<AnswerTarget> {
  const course =
    target.kind === "problem"
      ? await client.query.academyCourses.findFirst({
          columns: { courseId: true },
          where: {
            AND: [
              LISTED_COURSE,
              { course: { brandProblems: { ...ANSWERED_PROBLEM, id: target.id } } },
            ],
          },
        })
      : null;

  return course ? { id: course.courseId, kind: "academy" } : target;
}
