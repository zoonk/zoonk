import "server-only";
import { checkPageWordRows } from "@zoonk/ai/tasks/people/check-page-words";
import { claimAssist } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";

/** Words others would see, under the row or the field they're in. */
export type PageWord = { id: string; text: string };

/** `ids` and `texts`: the things whose words didn't pass, and those words as they were sent. */
export type RefusedWords = { ids: string[]; status: "refused"; texts: string[] };

export type WordsCheck = RefusedUsage | RefusedWords | { status: "passed" };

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

  const found = words.filter((_, index) => refused[index]);

  return found.length > 0
    ? {
        ids: [...new Set(found.map(({ id }) => id))],
        status: "refused",
        texts: [...new Set(found.map(({ text }) => text))],
      }
    : { status: "passed" };
}
