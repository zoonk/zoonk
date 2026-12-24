import { type TransactionClient } from "@zoonk/db";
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
  const problem = await db.brandProblem.findUniqueOrThrow({
    include: { course: true },
    where: { id: problemId },
  });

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
  { course, now, problemId }: { course: NewCourse; now: Date; problemId?: string },
): Promise<void> {
  const { description, id: courseId, language, organizationId, productId, title } = course;
  const answers = { answerable: true, courseId, publishedAt: now };
  const key = getProblemIdentityKey(title);
  const identity = { identityKey: key, language, organizationId };

  const same = await tx.brandProblem.findUnique({
    where: problemId ? { id: problemId } : { organizationLanguageIdentity: identity },
  });

  // Nobody at the company read what a visitor brought, so it goes public in the course's words.
  const isVisitors = same && same.publishedAt === null && same.starterPosition === null;

  const problem =
    same && !same.courseId
      ? await tx.brandProblem.update({
          data: { ...answers, ...(isVisitors && { summary: description, title }) },
          where: { id: same.id },
        })
      : await tx.brandProblem.create({
          data: {
            ...identity,
            ...answers,
            identityKey: same ? `${key} ${courseId}` : key,
            summary: description,
            title,
          },
        });

  if (isVisitors) {
    await tx.brandProblemProduct.updateMany({
      data: { line: description },
      where: { problemId: problem.id },
    });
  }

  if (productId) {
    await tx.brandProblemProduct.createMany({
      data: [{ line: description, position: 0, problemId: problem.id, productId }],
      skipDuplicates: true,
    });
  }

  await placeCourse(tx, { ...course, productId: productId ?? null });
}
