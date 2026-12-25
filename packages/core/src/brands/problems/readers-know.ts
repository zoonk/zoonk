import "server-only";
import { db } from "@zoonk/db";
import { getAnswerChapterKey } from "./answer-chapter";
import { findAnsweringCompany } from "./company-pages";

/**
 * Where a company's lessons start: what people who use the product that helps most already have. One
 * product decides, since what another asks of its own customers may be more than this need takes.
 */
export async function loadCustomersKnow(productIds: readonly string[]): Promise<string | null> {
  const [productId] = productIds;

  const product = productId
    ? await db.query.products.findFirst({ where: { archivedAt: { isNull: true }, id: productId } })
    : null;

  return product?.customersKnow ?? null;
}

/** Where a job's lessons start: what its posting expects of whoever applies. */
async function loadApplicantsKnow(courseId: string): Promise<string | null> {
  const prefix = getAnswerChapterKey({ id: "", kind: "opening", language: "" });

  const chapter = await db.query.chapters.findFirst({
    where: { homeCourseId: courseId, identityKey: { like: `${prefix}%` } },
  });

  const opening =
    chapter &&
    (await db.query.brandOpenings.findFirst({
      where: { id: chapter.identityKey.slice(prefix.length) },
    }));

  return opening?.applicantsKnow ?? null;
}

/** What everyone who takes a course's lessons already has; undefined for any but a company's answer. */
export async function loadCourseReadersKnow(courseId: string | null): Promise<string | undefined> {
  const company = courseId ? await findAnsweringCompany(courseId) : null;

  if (!courseId || !company) {
    return;
  }

  return (
    (await loadCustomersKnow(company.productIds)) ??
    (await loadApplicantsKnow(courseId)) ??
    undefined
  );
}
