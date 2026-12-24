import { type BrandSite, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";

/** An invented company with a page, at the address its visitors open. */
export async function visitedCompany({ name, site }: { name: string; site?: Partial<BrandSite> }) {
  const company = await brandSiteFixture({ name, site });
  const { organization, page, product } = company;
  const host = `${organization.slug}.zoonk.app`;

  return {
    host,
    name,
    organizationId: organization.id,
    previewKey: company.site.previewKey,
    product,
    question: page.question,
    slug: organization.slug,
    url: `https://${host}`,
  };
}

/** The company pays for its page, so it can have an address of its own. */
export function subscribeCompany(organizationId: string) {
  return prisma.orm.public.Subscription.create({
    periodStart: new Date(),
    plan: "brand",
    referenceId: organizationId,
    status: "active",
  });
}
