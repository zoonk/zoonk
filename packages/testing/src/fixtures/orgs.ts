import { randomUUID } from "node:crypto";
import { type Organization, prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";

function organizationAttrs(
  attrs?: Partial<Organization>,
): Omit<Organization, "id" | "createdAt" | "updatedAt"> {
  return {
    description: null,
    domain: null,
    kind: "brand",
    logo: null,
    logoOwedAt: null,
    metadata: null,
    name: "Test Organization",
    slug: `test-org-${randomUUID()}`,
    stripeCustomerId: null,
    website: null,
    ...attrs,
  };
}

export async function organizationFixture(attrs?: Partial<Organization>) {
  const params = organizationAttrs(attrs);

  const org = await prisma.orm.public.Organization.create({
    ...params,
    createdAt: new Date(),
    id: randomUUID(),
  });

  return org;
}

export async function aiOrganizationFixture() {
  // One statement that waits for another writer of the organization instead of failing on it.
  await prisma.orm.public.Organization.createAndCount(
    [{ id: randomUUID(), kind: "brand", name: "Zoonk AI", slug: AI_ORG_SLUG }],
    { onConflict: "skip" },
  );

  return prisma.orm.public.Organization.where({ slug: AI_ORG_SLUG }).firstOrThrow();
}
