import "server-only";
import { db } from "@zoonk/db";
import { io } from "next/cache";
import { isSharedDomain } from "../../../brands/pages/company-email";
import { getSession } from "../../../users/get-session";

export type Account = {
  /** In lowercase. They proved it's theirs. */
  email: string;
  id: string;
  name: string;
  /** Null for a domain anybody can have. */
  workDomain: string | null;
};

/** Read again. Null for a guest, a closed account, an email nobody proved and staff looking through somebody's. */
export async function readAccount(): Promise<Account | null> {
  const [session] = await Promise.all([getSession(), io()]);

  const live =
    session &&
    (await db.query.sessions.findFirst({
      columns: { expiresAt: true, impersonatedBy: true, userId: true },
      where: { id: session.session.id },
      with: { user: true },
    }));

  if (
    !live ||
    live.userId !== session.user.id ||
    live.expiresAt <= new Date() ||
    live.impersonatedBy ||
    live.user.banned ||
    !live.user.emailVerified ||
    live.user.isAnonymous
  ) {
    return null;
  }

  const { id, name } = live.user;
  const email = live.user.email.toLowerCase();
  const domain = email.split("@").at(-1) ?? "";
  return { email, id, name, workDomain: domain && !isSharedDomain(domain) ? domain : null };
}
