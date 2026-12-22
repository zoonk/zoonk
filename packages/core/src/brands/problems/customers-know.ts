import "server-only";
import { prisma } from "@zoonk/db";
import { findAnsweringCompany } from "./company-pages";

/**
 * Where a company's lessons start: what people who use the product that helps most already have. One
 * product decides, since what another asks of its own customers may be more than this need takes.
 */
export async function loadCustomersKnow(productIds: readonly string[]): Promise<string | null> {
  const [productId] = productIds;

  const product = productId
    ? await prisma.product.findUnique({ where: { archivedAt: null, id: productId } })
    : null;

  return product?.customersKnow ?? null;
}

/** What everyone who takes a course's lessons already has; undefined for any but a company's answer. */
export async function loadCourseReadersKnow(courseId: string | null): Promise<string | undefined> {
  const company = courseId ? await findAnsweringCompany(courseId) : null;
  return (company && (await loadCustomersKnow(company.productIds))) ?? undefined;
}
