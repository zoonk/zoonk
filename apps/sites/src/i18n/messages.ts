import "server-only";
import { learnMessages } from "@zoonk/learn/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerWebMessages } from "@zoonk/learner-web/messages";
import { playerMessages } from "@zoonk/player/messages";

export async function getAllMessages(locale: string) {
  const [player, learn, learnerWeb] = await Promise.all([
    playerMessages(locale),
    learnMessages(locale),
    learnerWebMessages(locale),
  ]);

  return mergeMessages(player, learn, learnerWeb);
}
