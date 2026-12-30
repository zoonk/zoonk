import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { placeCourse } from "../../brands/academy/place-course";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";

type NewCourse = {
  description: string;
  id: string;
  language: string;
  organizationId: string;
  /** What it teaches to use, shown beside it. */
  productId?: string;
  title: string;
};

/** Why a course can't be what answers this problem. */
export async function answerProblem(
  db: TransactionClient,
  { language, problemId }: { language: string; problemId: string },
): Promise<string | null> {
  const problem = foundRow(
    await db.query.brandProblems.findFirst({ where: { id: problemId }, with: { course: true } }),
  );

  if (problem.language !== language) {
    return `That problem is in ${problem.language}. Write the course in it, or leave problemId out.`;
  }

  return problem.course
    ? `That problem already has a course, "${problem.course.title}". Change that one, or leave problemId out.`
    : null;
}

/**
 * Puts a course on the company's page, last in its first group, and gives it to whoever brings what
 * it solves: the problem it was written for, or one in its own words.
 */
export async function offerCourse(
  tx: TransactionClient,
  { course, problemId }: { course: NewCourse; problemId?: string },
): Promise<void> {
  const { description, id: courseId, language, organizationId, productId, title } = course;
  const answers = { answerable: true, courseId };
  const key = getProblemIdentityKey(title);
  const identity = { identityKey: key, language, organizationId };

  const same = await tx.query.brandProblems.findFirst({
    where: problemId ? { id: problemId } : identity,
  });

  const isUnanswered = same && !same.courseId;

  const problem = isUnanswered
    ? foundRow(
        await tx
          .update(tables.brandProblems)
          // Others are told this problem when they bring it, so in words the company wrote. A visitor's
          // own stay as they sent them, for the team to see what it answered.
          .set({ ...answers, ...(!same.fromVisitor && { summary: description, title }) })
          .where(eq(tables.brandProblems.id, same.id))
          .returning(),
      )
    : foundRow(
        await tx
          .insert(tables.brandProblems)
          .values({
            ...identity,
            ...answers,
            identityKey: same ? `${key} ${courseId}` : key,
            summary: description,
            title,
          })
          .returning(),
      );

  if (isUnanswered) {
    await tx
      .update(tables.brandProblemProducts)
      .set({ line: description })
      .where(eq(tables.brandProblemProducts.problemId, problem.id));
  }

  if (productId) {
    await tx
      .insert(tables.brandProblemProducts)
      .values([{ line: description, position: 0, problemId: problem.id, productId }])
      .onConflictDoNothing();
  }

  await placeCourse(tx, { ...course, productId: productId ?? null });
}
