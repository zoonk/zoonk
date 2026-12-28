import "server-only";
import { type User, db } from "@zoonk/db";

type Account = Pick<User, "email" | "id" | "name">;

/** These accounts, but for those that are in the school already. */
export async function readAccountsOutside({
  schoolId,
  userIds,
}: {
  schoolId: string;
  userIds: readonly string[];
}): Promise<ReadonlyMap<string, Account>> {
  const users =
    userIds.length > 0
      ? await db.query.users.findMany({
          columns: { email: true, id: true, name: true },
          where: { NOT: { schoolLogins: { schoolId } }, id: { in: [...userIds] } },
        })
      : [];

  return new Map(users.map((user) => [user.id, user]));
}

/** The account an address has, whatever school it's in. */
export async function findAccountId(email: string): Promise<string | null> {
  const user = await db.query.users.findFirst({ columns: { id: true }, where: { email } });
  return user?.id ?? null;
}
