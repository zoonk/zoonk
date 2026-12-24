import "server-only";
import { saveFeedbackMessage } from "../../feedback/_utils/save-feedback-message";
import { readBankQuestion } from "../../library/items/practice-bank";

/**
 * Tells our team that a question of the bank has a wrong key, so it's looked at for everyone who gets it.
 * It names the question and what's right, and nothing of the school, the teacher or the class.
 */
export async function reportWrongKey({
  itemId,
  right,
}: {
  itemId: string;
  /** Where the right choice is in the bank's own order. Null when none is. */
  right: number | null;
}): Promise<void> {
  const item = await readBankQuestion(itemId);

  if (!item) {
    return;
  }

  const choices =
    item.format === "multipleChoice"
      ? item.content.options.map(({ text }) => text)
      : ["True", "False"];

  const said = right === null ? null : choices[right];

  await saveFeedbackMessage({
    context: { contentId: itemId, contentKind: "item", platform: "web", topic: "problem" },
    email: null,
    message: said
      ? `A teacher says this question's key is wrong. They marked as right: ${said}`
      : "A teacher says this question's key is wrong, and that none of its answers is right.",
    subject: "Zoonk Schools: a wrong key in a test",
    userId: null,
  });
}
