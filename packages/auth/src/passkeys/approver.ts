import { db } from "@zoonk/db";

/**
 * Whether a passkey of `userId`'s approves changes to what others see, as staff's and a company
 * team's do. For anyone else it only logs them in, which a code we email does too.
 */
export async function approvesWithPasskey(userId: string): Promise<boolean> {
  const [user, member] = await Promise.all([
    db.query.users.findFirst({ columns: { role: true }, where: { id: userId } }),
    db.query.members.findFirst({ columns: { id: true }, where: { userId } }),
  ]);

  return user?.role === "admin" || Boolean(member);
}
