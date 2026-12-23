import "server-only";
import { brandPriceMessages } from "@zoonk/brand-prices/messages";
import { dashboardMessages } from "@zoonk/dashboard/messages";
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
  const [player, learn, learnerWeb, prices, dashboard, site] = await Promise.all([
    playerMessages(locale),
    learnMessages(locale),
    learnerWebMessages(locale),
    brandPriceMessages(locale),
    dashboardMessages(locale),
    siteMessages(locale),
  ]);

  return mergeMessages(player, learn, learnerWeb, prices, dashboard, site);
}
