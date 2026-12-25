import { db, matching, tables } from "@zoonk/db";
import { isAutomatedTestRequest } from "@zoonk/utils/automated-test";
import { type GenericEndpointContext } from "better-auth";

/**
 * An account a Firebase Test Lab device signs in to (Google Play's pre-launch robots, as a guest or
 * with Google) is no learner, so stats, PostHog's test-account filter and staff reviews leave it out
 * as they do staff accounts. A store's human reviewer signs in from a phone of their own, so stays a
 * learner.
 */
export async function markAutomatedTestAccount({
  context,
  userId,
}: {
  context: GenericEndpointContext | null;
  userId: string;
}): Promise<void> {
  if (!isAutomatedTestRequest(context?.headers)) {
    return;
  }

  await db
    .update(tables.users)
    .set({ analyticsDisabled: true })
    .where(matching.users({ analyticsDisabled: false, id: userId }));
}
