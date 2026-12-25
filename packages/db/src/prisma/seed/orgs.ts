import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { type PrismaClient } from "../../generated/prisma/client";
import { type SeedUsers } from "./users";

export async function seedOrganizations(prisma: PrismaClient, users: SeedUsers): Promise<void> {
  await prisma.organization.upsert({
    create: {
      members: {
        create: [
          { role: "owner", userId: users.owner.id },
          { role: "admin", userId: users.admin.id },
          { role: "member", userId: users.member.id },
        ],
      },
      name: "Zoonk AI",
      slug: AI_ORG_SLUG,
    },
    update: {},
    where: { slug: AI_ORG_SLUG },
  });
}
