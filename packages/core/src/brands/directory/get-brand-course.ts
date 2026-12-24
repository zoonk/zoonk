import "server-only";
import { getAcademyCourse } from "../academy/get-academy";
import { toBrandCourse } from "./_utils/brand-course";
import { getBrandProfile } from "./get-brand-profile";

/**
 * The course at an address on a company's page, in the reader's language, or in the one its address
 * is in when it has no other. The course is null once it left the page. Nothing of a page nobody
 * claimed is found, its courses included.
 */
export async function getBrandCourse({
  brandSlug,
  courseSlug,
  language,
}: {
  brandSlug: string;
  courseSlug: string;
  language: string;
}) {
  const brand = await getBrandProfile({ brandSlug, language });

  if (brand?.kind !== "company") {
    return null;
  }

  const found = await getAcademyCourse({ language, organizationId: brand.id, slug: courseSlug });
  return { brand, course: found && toBrandCourse(found), language: found?.language ?? null };
}
