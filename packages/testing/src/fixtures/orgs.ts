import { randomUUID } from "node:crypto";
import { type Organization, db, foundRow, tables } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";

function organizationAttrs(
  attrs?: Partial<Organization>,
): Omit<Organization, "id" | "createdAt" | "updatedAt"> {
  return {
    description: null,
    domain: null,
    kind: "brand",
    links: null,
    logo: null,
    logoColor: null,
    logoOwedAt: null,
    metadata: null,
    name: "Test Organization",
    slug: `test-org-${randomUUID()}`,
    stripeCustomerId: null,
    topicAttempts: 0,
    topicsOwedAt: null,
    website: null,
    ...attrs,
  };
}

export async function organizationFixture(attrs?: Partial<Organization>) {
  const params = organizationAttrs(attrs);

  const org = foundRow(
    await db
      .insert(tables.organizations)
      .values({ ...params, createdAt: new Date(), id: randomUUID() })
      .returning(),
  );

  return org;
}

export async function aiOrganizationFixture() {
  // One statement that waits for another writer of the organization instead of failing on it.
  await db
    .insert(tables.organizations)
    .values([{ id: randomUUID(), kind: "brand", name: "Zoonk AI", slug: AI_ORG_SLUG }])
    .onConflictDoNothing();

  return db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }).then(foundRow);
}
