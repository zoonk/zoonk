import "server-only";
import { and, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getPasskeysCacheTag } from "../cache/tags";
import { isStaffAccount } from "../staff/staff-account";
import { getSession } from "./get-session";

export type PasskeyView = { createdAt: Date | null; id: string; name: string | null };

/** A passkey approves content changes, which staff make in Admin and a company's team on its site. */
async function approvesChanges(user: { id: string; role?: string | null }): Promise<boolean> {
  if (isStaffAccount(user)) {
    return true;
  }

  const member = await prisma.orm.public.Member.where((row) =>
    and(
      row.organization.some((organization) =>
        organization.brandSite.some((brandSite) =>
          and(brandSite.claimedAt.isNotNull(), brandSite.removedAt.isNull()),
        ),
      ),
      row.userId.eq(user.id),
    ),
  )
    .select("id")
    .first();

  return member !== null;
}

/** The signed-in person's passkeys, oldest first. Null when they have nothing to approve with one. */
export async function getPasskeys(): Promise<PasskeyView[] | null> {
  "use cache: private";

  const session = await getSession();

  if (!session || !(await approvesChanges(session.user))) {
    return null;
  }

  cacheTag(getPasskeysCacheTag(session.user.id));

  return prisma.orm.public.Passkey.where({ userId: session.user.id })
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
    .select("createdAt", "id", "name")
    .all();
}

/**
 * Better Auth's passkey endpoints write from the browser, where no core write can expire the
 * list, so the page that called them asks for it to be read again.
 */
export async function expirePasskeys(): Promise<void> {
  const session = await getSession();

  if (session) {
    revalidateCacheTags([getPasskeysCacheTag(session.user.id)]);
  }
}
