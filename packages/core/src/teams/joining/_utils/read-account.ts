import "server-only";
import { prisma } from "@zoonk/db";
import { io } from "next/cache";
import { isSharedDomain } from "../../../brands/pages/company-email";
import { getSession } from "../../../users/get-session";

export type Account = {
  email: string;
  id: string;
  isEmailProven: boolean;
  name: string;
  /** The domain of their email, once they proved it's theirs and when it isn't one anybody can have. */
  workDomain: string | null;
};

/** Whoever is signed in, read again. Null for a guest, a closed account and staff looking through somebody's. */
export async function readAccount(): Promise<Account | null> {
  const [session] = await Promise.all([getSession(), io()]);

  const live =
    session &&
    (await prisma.session.findUnique({
      select: { expiresAt: true, impersonatedBy: true, user: true, userId: true },
      where: { id: session.session.id },
    }));

  if (
    !live ||
    live.userId !== session.user.id ||
    live.expiresAt <= new Date() ||
    live.impersonatedBy ||
    live.user.banned ||
    live.user.isAnonymous
  ) {
    return null;
  }

  const { email, emailVerified, id, name } = live.user;
  const domain = email.toLowerCase().split("@").at(-1) ?? "";
  const isTheirs = emailVerified && domain !== "" && !isSharedDomain(domain);

  return {
    email: email.toLowerCase(),
    id,
    isEmailProven: emailVerified,
    name,
    workDomain: isTheirs ? domain : null,
  };
}
