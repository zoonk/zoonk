import { closeDatabase, db, eq, tables } from "@zoonk/db";

export async function cleanupVerifications(email: string): Promise<void> {
  const identifier = `sign-in-otp-${email}`;
  await db.delete(tables.verifications).where(eq(tables.verifications.identifier, identifier));
}

export async function disconnectDb(): Promise<void> {
  await closeDatabase();
}
