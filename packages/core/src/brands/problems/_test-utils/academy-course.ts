import { type AcademyCourseKind, prisma } from "@zoonk/db";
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
  const shelf = await prisma.academyShelf.create({ data: { organizationId, position: 0 } });

  const place = originalId ? { originalId } : { kind, position: 0, productId, shelfId: shelf.id };

  return prisma.course.create({
    data: {
      academyCourse: {
        create: {
          ...place,
          language,
          line: "A dirty chain wears out twice as fast.",
          plan: PROMISED.map((lesson) => ({ does: null, title: lesson })) satisfies AcademyPlan,
        },
      },
      isPublished: false,
      language,
      normalizedTitle: normalizeString(title),
      organizationId,
      outlineStatus: "pending",
      slug: `${normalizeString(title).replaceAll(" ", "-")}-${language}`,
      title,
      visibility: "public",
    },
  });
}

/** A company whose page has a course nobody has started. */
export async function academyCompany(site: Parameters<typeof brandSiteFixture>[0] = {}) {
  const brand = await brandSiteFixture(site);
  const { organization, product } = brand;
  const place = { organizationId: organization.id, productId: product.id };
  const course = await academyCourseFixture(place);

  return { ...brand, ...place, brandSlug: organization.slug, course };
}
