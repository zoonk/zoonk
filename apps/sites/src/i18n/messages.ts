import "server-only";
import { brandPriceMessages } from "@zoonk/brand-prices/messages";
import { editorMessages } from "@zoonk/editor/messages";
import { learnMessages } from "@zoonk/learn/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerWebMessages } from "@zoonk/learner-web/messages";
import { playerMessages } from "@zoonk/player/messages";
import { readCatalog } from "@zoonk/utils/message-catalog";

type Messages = Record<string, unknown>;

async function siteMessages(locale: string): Promise<Messages> {
  return readCatalog(
    await import(`../../messages/${locale}.po`),
    `site messages for locale "${locale}"`,
  );
}

export async function getAllMessages(locale: string) {
  const [player, learn, learnerWeb, prices, editor, site] = await Promise.all([
    playerMessages(locale),
    learnMessages(locale),
    learnerWebMessages(locale),
    brandPriceMessages(locale),
    editorMessages(locale),
    siteMessages(locale),
  ]);

  return mergeMessages(player, learn, learnerWeb, prices, editor, site);
}
