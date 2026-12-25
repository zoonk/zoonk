import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { type TransactionClient, tables } from "../index";
import { type SeedUsers } from "./users";

/** Only a new organization gets the seed's members, so a reseed never brings back one that was removed. */
export async function seedOrganizations(db: TransactionClient, users: SeedUsers): Promise<void> {
  const [created] = await db
    .insert(tables.organizations)
    .values({ name: "Zoonk AI", slug: AI_ORG_SLUG })
    .onConflictDoNothing({ target: tables.organizations.slug })
    .returning();

  if (created) {
    await db.insert(tables.members).values([
      { organizationId: created.id, role: "owner", userId: users.owner.id },
      { organizationId: created.id, role: "admin", userId: users.admin.id },
      { organizationId: created.id, role: "member", userId: users.member.id },
    ]);
  }
}
