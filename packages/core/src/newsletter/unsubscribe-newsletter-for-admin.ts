import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getNewsletterCacheTag } from "../cache/tags";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";

/** For someone who asked support to stop it: kept as off, like the account's own switch. */
export async function unsubscribeNewsletterForAdmin({
  approval,
  subscriberId,
}: {
  approval?: PasskeyAssertion;
  subscriberId: string;
}): Promise<StaffWriteHold | { status: "forbidden" | "notFound" | "ready" | "unauthorized" }> {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "unsubscribeNewsletter", subscriberId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!isUuid(subscriberId)) {
    return { status: "notFound" };
  }

  const subscriber = await db.query.newsletterSubscribers.findFirst({
    columns: { userId: true },
    where: { id: subscriberId },
  });

  if (!subscriber) {
    return { status: "notFound" };
  }

  await db
    .update(tables.newsletterSubscribers)
    .set({ unsubscribedAt: new Date() })
    .where(matching.newsletterSubscribers({ id: subscriberId, unsubscribedAt: { isNull: true } }));

  if (subscriber.userId) {
    revalidateCacheTags([getNewsletterCacheTag(subscriber.userId)]);
  }

  return { status: "ready" };
}
