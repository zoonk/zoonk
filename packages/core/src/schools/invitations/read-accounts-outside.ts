import "server-only";
import { type User, prisma } from "@zoonk/db";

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
      ? await prisma.user.findMany({
          select: { email: true, id: true, name: true },
          where: { id: { in: [...userIds] }, schoolLogins: { none: { schoolId } } },
        })
      : [];

  return new Map(users.map((user) => [user.id, user]));
}
