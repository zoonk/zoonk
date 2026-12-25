import { type AcademyCourseKind, db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { normalizeString } from "@zoonk/utils/string";
import { type AcademyPlan } from "../../academy/academy-plan";

export const PROMISED = ["Oil a clean chain", "Hear a worn chain", "Swap the chain"];

/** A course on a company's page, with no lesson written. */
export async function academyCourseFixture({
  kind = "idea",
  language = "en",
  organizationId,
  originalId,
  productId,
  title = "Stop your chain from skipping",
}: {
  kind?: AcademyCourseKind;
  language?: string;
  organizationId: string;
  /** The course it translates, which holds its place. */
  originalId?: string;
  productId: string;
  title?: string;
}) {
  const shelf = foundRow(
    await db.insert(tables.academyShelves).values({ organizationId, position: 0 }).returning(),
  );

  const place = originalId ? { originalId } : { kind, position: 0, productId, shelfId: shelf.id };

  const course = foundRow(
    await db
      .insert(tables.courses)
      .values({
        isPublished: false,
        language,
        normalizedTitle: normalizeString(title),
        organizationId,
        outlineStatus: "pending",
        slug: `${normalizeString(title).replaceAll(" ", "-")}-${language}`,
        title,
        visibility: "public",
      })
      .returning(),
  );

  await db
    .insert(tables.academyCourses)
    .values({
      ...place,
      courseId: course.id,
      language,
      line: "A dirty chain wears out twice as fast.",
      plan: PROMISED.map((lesson) => ({ does: null, title: lesson })) satisfies AcademyPlan,
    });

  return course;
}

/** A company whose page has a course nobody has started. */
export async function academyCompany(site: Parameters<typeof brandSiteFixture>[0] = {}) {
  const brand = await brandSiteFixture(site);
  const { organization, product } = brand;
  const place = { organizationId: organization.id, productId: product.id };
  const course = await academyCourseFixture(place);

  return { ...brand, ...place, brandSlug: organization.slug, course };
}
