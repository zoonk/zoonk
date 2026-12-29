import "server-only";
import { db } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { type WordsCheck, checkPageWords } from "./check-page";
import { type PageWord, toRefusedWords } from "./refused-words";
import {
  type AskedCheck,
  type PageChange,
  askForCheck,
  findWaitingChange,
  followCheck,
  overtakeWaiting,
  runOwnCheck,
} from "./waiting-changes";

/** `followed`: the same change sent before was running it, so ask again to hear its answer. */
export type AskedWordsCheck = WordsCheck | { status: "followed" };

/** After the write that asked for it commits, since a check never holds the owner's lock. */
export async function settleWordsCheck({
  asked,
  change,
  words,
}: {
  asked: AskedCheck;
  change: PageChange;
  words: readonly PageWord[];
}): Promise<AskedWordsCheck> {
  const { userId } = change;

  if (asked.status === "answered") {
    return toRefusedWords(words, asked.refused) ?? { status: "passed" };
  }

  if (asked.status === "theirs") {
    await followCheck(change, asked.checkId);
    return { status: "followed" };
  }

  const { checkId } = asked;

  return runOwnCheck({
    check: () => checkPageWords({ checkId, userId, words }),
    checkId,
    toAnswer: (result) => {
      if (result.status === "passed") {
        return words.map(() => false);
      }

      return result.status === "refused"
        ? words.map(({ text }) => result.texts.includes(text))
        : null;
    },
    userId,
  });
}

/**
 * For words another system saves, such as the account's name. `overtaken`: they changed them again
 * while these were being checked, so these aren't saved.
 */
export async function checkChangedWords({
  change,
  isAgain = false,
  words,
}: {
  change: PageChange;
  isAgain?: boolean;
  words: readonly PageWord[];
}): Promise<WordsCheck | { status: "overtaken" }> {
  const asked = await db.transaction(async (tx) => {
    await lockLearner(tx, { userId: change.userId });

    if (isAgain && !(await findWaitingChange(change, tx))) {
      return null;
    }

    await overtakeWaiting(tx, change);
    return askForCheck(tx, { change, subject: words });
  });

  if (!asked) {
    return { status: "overtaken" };
  }

  const check = await settleWordsCheck({ asked, change, words });

  if (check.status === "followed") {
    return checkChangedWords({ change, isAgain: true, words });
  }

  return check.status === "passed" && !(await findWaitingChange(change))
    ? { status: "overtaken" }
    : check;
}
