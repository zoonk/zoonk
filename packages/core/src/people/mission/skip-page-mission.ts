import "server-only";
import { db } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getPersonCacheTag } from "../../cache/tags";
import { readPageOwner } from "../profile/_utils/page-owner";
import { type OwnPageRefusal } from "../profile/write-result";
import { readPageSteps } from "./_utils/page-steps";
import { endPageMission } from "./settle-page-mission";

/** Stops offering it for good. Their page stays as it is. */
export async function skipPageMission(): Promise<OwnPageRefusal | { status: "ready" }> {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;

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
