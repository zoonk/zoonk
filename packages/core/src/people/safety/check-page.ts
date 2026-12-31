import "server-only";
import { checkPageWordRows } from "@zoonk/ai/tasks/people/check-page-words";
import { claimAssist } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";
import { type PageWord, type RefusedWords, toRefusedWords } from "./refused-words";

export type WordsCheck = RefusedUsage | RefusedWords | { status: "passed" };

/** Whether these may be on a public page. `userId` is the session's. */
export async function checkPageWords({
  checkId,
  userId,
  words,
}: {
  checkId: string;
  userId: string;
  words: readonly PageWord[];
}): Promise<WordsCheck> {
  const usage = await claimAssist(checkId);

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

  return toRefusedWords(words, refused) ?? { status: "passed" };
}
