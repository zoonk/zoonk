import "server-only";
import { companyPriceMessages } from "@zoonk/company-prices/messages";
import { editorMessages } from "@zoonk/editor/messages";
import { learnMessages } from "@zoonk/learn/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerWebMessages } from "@zoonk/learner-web/messages";
import { playerMessages } from "@zoonk/player/messages";
import { isJsonObject } from "@zoonk/utils/json";

type Messages = Record<string, unknown>;

async function siteMessages(locale: string): Promise<Messages> {
  const translations: unknown = await import(`../../messages/${locale}.po`);

  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`Could not load site messages for locale "${locale}".`);
  }

  return translations.default;
}

export async function getAllMessages(locale: string) {
  const [player, learn, learnerWeb, prices, editor, site] = await Promise.all([
    playerMessages(locale),
    learnMessages(locale),
    learnerWebMessages(locale),
    companyPriceMessages(locale),
    editorMessages(locale),
    siteMessages(locale),
  ]);

  return mergeMessages(player, learn, learnerWeb, prices, editor, site);
}
