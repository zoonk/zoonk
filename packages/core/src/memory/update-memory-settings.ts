import "server-only";
import { tables } from "@zoonk/db";
import { after } from "next/server";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getMemoryCacheTag } from "../cache/tags";
import { dropAudienceJudgments } from "../goals/_utils/owe-audience-judgments";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getSession } from "../users/get-session";
import { forgetExampleLines } from "./_utils/forget-example-lines";
import { isMemoryEnabled } from "./_utils/memory-access";
import { type MemorySettingsUpdateInput } from "./memory-contract";

export async function updateMemorySettings(
  input: MemorySettingsUpdateInput,
): Promise<{ enabled: boolean; status: "updated" } | { status: "unauthorized" }> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const changed = await writeLearnerChange({ userId }, async (tx) => {
    if ((await isMemoryEnabled(userId, tx)) === input.enabled) {
      return unchanged(false);
    }

    await tx
      .insert(tables.userLearningProfiles)
      .values({ memoryEnabled: input.enabled, userId })
      .onConflictDoUpdate({
        set: { memoryEnabled: input.enabled },
        target: tables.userLearningProfiles.userId,
      });

    if (!input.enabled) {
      await forgetExampleLines({ client: tx, userId });
      await dropAudienceJudgments({ tx, userId });
    }

    return true;
  });

  if (changed && !input.enabled) {
    after(() => trackLearnerEvents({ events: [{ name: "Memory Turned Off" }], userId }));
  }

  if (changed) {
    revalidateCacheTags([getMemoryCacheTag(userId)]);
  }

  return { enabled: input.enabled, status: "updated" };
}
