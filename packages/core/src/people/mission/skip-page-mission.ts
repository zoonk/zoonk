import "server-only";
import { db } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getPersonCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { readPageSteps } from "./_utils/page-steps";
import { endPageMission } from "./settle-page-mission";

/** Stops offering it for good. Their page stays as it is. */
export async function skipPageMission(): Promise<{
  status: "accountNeeded" | "ready" | "unauthorized";
}> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (session.user.isAnonymous) {
    return { status: "accountNeeded" };
  }

  const userId = session.user.id;

  await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const now = new Date();

    if (await readPageSteps({ client: tx, now, userId })) {
      await endPageMission(tx, { now, userId });
    }
  });

  revalidateCacheTags([getPersonCacheTag(userId)]);
  return { status: "ready" };
}
