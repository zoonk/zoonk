import { type TransactionClient, type User, foundRow, tables } from "../index";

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

export async function seedUsers(db: TransactionClient): Promise<SeedUsers> {
  const owner = foundRow(
    await db
      .insert(tables.users)
      .values({
        email: SEED_USER_EMAILS.owner,
        emailVerified: true,
        name: "Owner User",
        role: "admin",
        username: "owner_user",
      })
      .onConflictDoUpdate({ set: { username: "owner_user" }, target: tables.users.email })
      .returning(),
  );

  const admin = foundRow(
    await db
      .insert(tables.users)
      .values({
        email: SEED_USER_EMAILS.admin,
        emailVerified: true,
        name: "Admin User",
        role: "admin",
        username: "admin_user",
      })
      .onConflictDoUpdate({ set: { username: "admin_user" }, target: tables.users.email })
      .returning(),
  );

  const member = foundRow(
    await db
      .insert(tables.users)
      .values({
        email: SEED_USER_EMAILS.member,
        emailVerified: true,
        name: "Member User",
        role: "member",
        username: "member_user",
      })
      .onConflictDoUpdate({ set: { username: "member_user" }, target: tables.users.email })
      .returning(),
  );

  const logoutTest = foundRow(
    await db
      .insert(tables.users)
      .values({
        email: SEED_USER_EMAILS.logoutTest,
        emailVerified: true,
        name: "Logout Test User",
        role: "member",
        username: "logout_test",
      })
      .onConflictDoUpdate({ set: { username: "logout_test" }, target: tables.users.email })
      .returning(),
  );

  const multiOrg = foundRow(
    await db
      .insert(tables.users)
      .values({
        email: SEED_USER_EMAILS.multiOrg,
        emailVerified: true,
        name: "Multi Org User",
        role: "admin",
        username: "multi_org",
      })
      .onConflictDoUpdate({ set: { username: "multi_org" }, target: tables.users.email })
      .returning(),
  );

  return { admin, logoutTest, member, multiOrg, owner };
}
