import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { type TransactionClient, tables } from "../index";
import { type SeedUsers } from "./users";

type SeedMember = { role: string; userId: string };

/** Only a new organization gets the seed's members, so a reseed never brings back one that was removed. */
async function seedOrganization(
  db: TransactionClient,
  { members, name, slug }: { members: readonly SeedMember[]; name: string; slug: string },
): Promise<void> {
  const [created] = await db
    .insert(tables.organizations)
    .values({ name, slug })
    .onConflictDoNothing({ target: tables.organizations.slug })
    .returning();

  if (created) {
    await db
      .insert(tables.members)
      .values(members.map((member) => ({ ...member, organizationId: created.id })));
  }
}

export async function seedOrganizations(db: TransactionClient, users: SeedUsers): Promise<void> {
  await Promise.all([
    seedOrganization(db, {
      members: [
        { role: "owner", userId: users.owner.id },
        { role: "admin", userId: users.admin.id },
        { role: "member", userId: users.member.id },
        { role: "admin", userId: users.multiOrg.id },
      ],
      name: "Zoonk AI",
      slug: AI_ORG_SLUG,
    }),
    seedOrganization(db, {
      members: [{ role: "owner", userId: users.multiOrg.id }],
      name: "Test Org",
      slug: "test-org",
    }),
  ]);
}
