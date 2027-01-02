import "server-only";
import { db, eq, tables } from "@zoonk/db";

/** With one, whoever loses the email they log in with still opens what they learned alone. */
export async function hasPasskey(userId: string): Promise<boolean> {
  return (await db.$count(tables.passkeys, eq(tables.passkeys.userId, userId))) > 0;
}
