import { type PrismaClient, type User } from "../../generated/prisma/client";

export type SeedUsers = { admin: User; member: User; owner: User };

export const SEED_USER_EMAILS = {
  admin: "admin@zoonk.test",
  member: "member@zoonk.test",
  owner: "owner@zoonk.test",
} as const satisfies Record<keyof SeedUsers, string>;

export async function seedUsers(prisma: PrismaClient): Promise<SeedUsers> {
  const owner = await prisma.user.upsert({
    create: {
      email: SEED_USER_EMAILS.owner,
      emailVerified: true,
      name: "Owner User",
      role: "admin",
      username: "owner_user",
    },
    update: { username: "owner_user" },
    where: { email: SEED_USER_EMAILS.owner },
  });

  const admin = await prisma.user.upsert({
    create: {
      email: SEED_USER_EMAILS.admin,
      emailVerified: true,
      name: "Admin User",
      role: "admin",
      username: "admin_user",
    },
    update: { username: "admin_user" },
    where: { email: SEED_USER_EMAILS.admin },
  });

  const member = await prisma.user.upsert({
    create: {
      email: SEED_USER_EMAILS.member,
      emailVerified: true,
      name: "Member User",
      role: "member",
      username: "member_user",
    },
    update: { username: "member_user" },
    where: { email: SEED_USER_EMAILS.member },
  });

  return { admin, member, owner };
}
