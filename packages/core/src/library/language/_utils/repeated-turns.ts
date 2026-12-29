import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { isSameText } from "./grammar-tip";

/**
 * The one-turn chat a lesson practices a word with, asked and answered again in its conversation.
 */
export function listRepeatedTurnProblems(content: LanguageLessonContent): string[] {
  const [first] = content.answer?.turns ?? [];

  const comesBack = content.conversation?.turns.some(
    ({ reply, them }) =>
      first &&
      isSameText(them.text, first.them.text) &&
      isSameText(reply.sentence, first.reply.sentence),
  );

  return first && comesBack
    ? [
        `“${first.them.text}” is answered with “${first.reply.sentence}” in \`answer\` and again in \`conversation\`, so the learner meets one screen twice. Fix: have the other person say something else in \`answer\`.`,
      ]
    : [];
}
