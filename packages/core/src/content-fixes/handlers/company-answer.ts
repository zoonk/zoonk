import { type TransactionClient, found } from "@zoonk/db";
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
  const problem = await db.orm.public.BrandProblem.where({ id: problemId })
    .include("course")
    .firstOrThrow();

  if (problem.language !== language) {
    return `That problem is in ${problem.language}. Write the course in it, or leave problemId out.`;
  }

  return problem.course
    ? `That problem already has a course, "${problem.course.title}". Change that one, or leave problemId out.`
    : null;
}

/**
 * Puts a course on the company's page, where people start one by picking what they want to do: it
 * answers the problem it was written for, or one in its own words.
 */
export async function offerCourse(
  tx: TransactionClient,
  { course, now, problemId }: { course: NewCourse; now: Date; problemId?: string },
): Promise<void> {
  const { description, id: courseId, language, organizationId, productId, title } = course;
  const answers = { answerable: true, courseId, publishedAt: now };
  const key = getProblemIdentityKey(title);
  const identity = { identityKey: key, language, organizationId };

  const same = await tx.orm.public.BrandProblem.where(
    problemId ? { id: problemId } : identity,
  ).first();

  // Nobody at the company read what a visitor brought, so it goes public in the course's words.
  const isVisitors = same && same.publishedAt === null && same.starterPosition === null;

  const problem =
    same && !same.courseId
      ? await found(
          tx.orm.public.BrandProblem.where({ id: same.id }).updateAll({
            ...answers,
            ...(isVisitors && { summary: description, title }),
          }),
        )
      : await tx.orm.public.BrandProblem.create({
          ...identity,
          ...answers,
          identityKey: same ? `${key} ${courseId}` : key,
          summary: description,
          title,
        });

  if (isVisitors) {
    await tx.orm.public.BrandProblemProduct.where({ problemId: problem.id }).updateAndCount({
      line: description,
    });
  }

  if (productId) {
    await tx.orm.public.BrandProblemProduct.createAndCount(
      [{ line: description, position: 0, problemId: problem.id, productId }],
      { onConflict: "skip" },
    );
  }
}
