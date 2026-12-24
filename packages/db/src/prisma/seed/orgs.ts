import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { type TransactionClient } from "../../index";
import { type SeedUsers } from "./users";

async function seedOrganization(
  prisma: TransactionClient,
  {
    members,
    name,
    slug,
  }: {
    members: { role: "admin" | "member" | "owner"; userId: string }[];
    name: string;
    slug: string;
  },
) {
  const existing = await prisma.orm.public.Organization.where({ slug }).select("id").first();

  if (!existing) {
    await prisma.orm.public.Organization.create({
      members: (member) => member.create(members),
      name,
      slug,
    });
  }
}

export async function seedOrganizations(
  prisma: TransactionClient,
  users: SeedUsers,
): Promise<void> {
  await Promise.all([
    seedOrganization(prisma, {
      members: [
        { role: "owner", userId: users.owner.id },
        { role: "admin", userId: users.admin.id },
        { role: "member", userId: users.member.id },
        { role: "admin", userId: users.multiOrg.id },
      ],
      name: "Zoonk AI",
      slug: AI_ORG_SLUG,
    }),
    seedOrganization(prisma, {
      members: [{ role: "owner", userId: users.multiOrg.id }],
      name: "Test Org",
      slug: "test-org",
    }),
  ]);
}
