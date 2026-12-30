import { randomUUID } from "node:crypto";
import { type BrandSite, db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { MS_PER_DAY } from "@zoonk/utils/date";

const DAYS_LEFT = 20;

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

/** The company pays for its page, so it can have an address of its own. */
export function subscribeCompany(organizationId: string, periodEnd?: Date) {
  return subscriptionFixture({
    periodEnd,
    periodStart: new Date(),
    plan: "brand",
    referenceId: organizationId,
  });
}

/** A company that pays for its page and has an address of its own. */
export async function openCompany() {
  const company = await brandSiteFixture({ name: "Cedar School" });
  const organizationId = company.organization.id;
  const hostname = `class-${randomUUID()}.example`;
  const verifiedAt = new Date();

  const [domain, subscription] = await Promise.all([
    db
      .insert(tables.siteDomains)
      .values({ challenge: randomUUID(), hostname, organizationId, verifiedAt })
      .returning()
      .then(foundRow),
    subscribeCompany(organizationId, new Date(Date.now() + DAYS_LEFT * MS_PER_DAY)),
  ]);

  return {
    ...company,
    client: {
      domainId: domain.id,
      hostname,
      organizationId,
      subscriptionId: subscription.id,
      verifiedAt,
    },
  };
}
