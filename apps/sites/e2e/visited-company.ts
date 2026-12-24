import { randomUUID } from "node:crypto";
import { type BrandSite, db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";

/** An invented company with a page, at the address its visitors open. */
export async function visitedCompany({ name, site }: { name: string; site?: Partial<BrandSite> }) {
  const company = await brandSiteFixture({ name, site });
  const { organization, product } = company;
  const host = `${organization.slug}.zoonk.app`;

  return {
    host,
    name,
    organizationId: organization.id,
    previewKey: company.site.previewKey,
    product,
    slug: organization.slug,
    url: `https://${host}`,
  };
}

/** A course on the company's page, with its lessons named and none written. */
export async function addCourse(
  {
    organizationId,
    product,
  }: Pick<Awaited<ReturnType<typeof visitedCompany>>, "organizationId" | "product">,
  {
    group,
    hiddenAt = null,
    title = "Hang a lamp that never flickers",
  }: { group?: string; hiddenAt?: Date | null; title?: string } = {},
) {
  const shelf = foundRow(
    await db.insert(tables.academyShelves).values({ organizationId, position: 0 }).returning(),
  );

  if (group) {
    await db
      .insert(tables.academyShelfTitles)
      .values({ language: "en", shelfId: shelf.id, title: group });
  }

  const course = foundRow(
    await db
      .insert(tables.courses)
      .values({
        language: "en",
        normalizedTitle: title.toLowerCase(),
        organizationId,
        slug: `lamp-${randomUUID()}`,
        title,
        visibility: "public",
      })
      .returning(),
  );

  await db
    .insert(tables.academyCourses)
    .values({
      courseId: course.id,
      hiddenAt,
      kind: "idea",
      language: "en",
      line: "A loose wire flickers, not the bulb.",
      plan: [{ does: null, title: "Find the loose wire" }],
      position: 0,
      productId: product.id,
      shelfId: shelf.id,
    });

  return course;
}

/** The company pays for its page, so it can have an address of its own. */
export function subscribeCompany(organizationId: string) {
  return db
    .insert(tables.subscriptions)
    .values({
      periodStart: new Date(),
      plan: "brand",
      referenceId: organizationId,
      status: "active",
    })
    .returning()
    .then(foundRow);
}
