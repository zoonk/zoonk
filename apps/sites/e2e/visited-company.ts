import { randomUUID } from "node:crypto";
import { type BrandSite, prisma } from "@zoonk/db";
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
  const shelf = await prisma.academyShelf.create({
    data: {
      organizationId,
      position: 0,
      titles: group ? { create: { language: "en", title: group } } : undefined,
    },
  });

  return prisma.course.create({
    data: {
      academyCourse: {
        create: {
          hiddenAt,
          kind: "idea",
          language: "en",
          line: "A loose wire flickers, not the bulb.",
          plan: [{ does: null, title: "Find the loose wire" }],
          position: 0,
          productId: product.id,
          shelfId: shelf.id,
        },
      },
      language: "en",
      normalizedTitle: title.toLowerCase(),
      organizationId,
      slug: `lamp-${randomUUID()}`,
      title,
      visibility: "public",
    },
  });
}

/** The company pays for its page, so it can have an address of its own. */
export function subscribeCompany(organizationId: string) {
  return prisma.subscription.create({
    data: { periodStart: new Date(), plan: "brand", referenceId: organizationId, status: "active" },
  });
}
