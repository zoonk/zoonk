import { type TransactionClient, type User, foundRow, tables } from "../index";

export type SeedUsers = { admin: User; member: User; owner: User };

export const SEED_USER_EMAILS = {
  admin: "admin@zoonk.test",
  member: "member@zoonk.test",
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

  return { admin, member, owner };
}
