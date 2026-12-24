import { type TransactionClient, type User } from "../../index";

export type SeedUsers = {
  admin: User;
  logoutTest: User;
  member: User;
  multiOrg: User;
  owner: User;
};

export const SEED_USER_EMAILS = {
  admin: "admin@zoonk.test",
  logoutTest: "logout-test@zoonk.test",
  member: "member@zoonk.test",
  multiOrg: "multi-org@zoonk.test",
  owner: "owner@zoonk.test",
} as const satisfies Record<keyof SeedUsers, string>;

export async function seedUsers(prisma: TransactionClient): Promise<SeedUsers> {
  const owner = await prisma.orm.public.User.upsert({
    conflictOn: ["email"],
    create: {
      email: SEED_USER_EMAILS.owner,
      emailVerified: true,
      name: "Owner User",
      role: "admin",
      username: "owner_user",
    },
    update: { username: "owner_user" },
  });

  const admin = await prisma.orm.public.User.upsert({
    conflictOn: ["email"],
    create: {
      email: SEED_USER_EMAILS.admin,
      emailVerified: true,
      name: "Admin User",
      role: "admin",
      username: "admin_user",
    },
    update: { username: "admin_user" },
  });

  const member = await prisma.orm.public.User.upsert({
    conflictOn: ["email"],
    create: {
      email: SEED_USER_EMAILS.member,
      emailVerified: true,
      name: "Member User",
      role: "member",
      username: "member_user",
    },
    update: { username: "member_user" },
  });

  const logoutTest = await prisma.orm.public.User.upsert({
    conflictOn: ["email"],
    create: {
      email: SEED_USER_EMAILS.logoutTest,
      emailVerified: true,
      name: "Logout Test User",
      role: "member",
      username: "logout_test",
    },
    update: { username: "logout_test" },
  });

  const multiOrg = await prisma.orm.public.User.upsert({
    conflictOn: ["email"],
    create: {
      email: SEED_USER_EMAILS.multiOrg,
      emailVerified: true,
      name: "Multi Org User",
      role: "admin",
      username: "multi_org",
    },
    update: { username: "multi_org" },
  });

  return { admin, logoutTest, member, multiOrg, owner };
}
