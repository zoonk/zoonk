import "server-only";
import { checkPageWordRows } from "@zoonk/ai/tasks/people/check-page-words";
import { claimAssist } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";

/** Words others would see, under the row or the field they're in. */
export type PageWord = { id: string; text: string };

export type WordsCheck = RefusedUsage | { ids: string[]; status: "refused" } | { status: "passed" };

/** Whether these may be on a public page. `userId` is the session's. */
export async function checkPageWords({
  userId,
  words,
}: {
  userId: string;
  words: readonly PageWord[];
}): Promise<WordsCheck> {
  if (words.length === 0) {
    return { status: "passed" };
  }

  const usage = await claimAssist();

  if (usage.status === "unauthorized") {
    throw new Error("Only a signed-in person's words are checked");
  }

  if (usage.status !== "allowed") {
    return usage;
  }

  const { refused } = await checkPageWordRows({
    analytics: { contentScope: "personal", distinctId: userId },
    rows: words.map(({ text }) => text),
  });

  const ids = words.filter((_, index) => refused[index]).map(({ id }) => id);
  return ids.length > 0 ? { ids: [...new Set(ids)], status: "refused" } : { status: "passed" };
}
