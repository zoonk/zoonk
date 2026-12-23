import "server-only";
import { companyPriceMessages } from "@zoonk/company-prices/messages";
import { learnMessages } from "@zoonk/learn/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerWebMessages } from "@zoonk/learner-web/messages";
import { isJsonObject } from "@zoonk/utils/json";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";

async function teamMessages(locale: string): Promise<Record<string, unknown>> {
  const translations: unknown = await import(`../../messages/${locale}.po`);

  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`Could not load the teams app's messages for locale "${locale}".`);
  }

  return translations.default;
}

export async function getAllMessages(locale: string) {
  const [learn, learnerWeb, prices, english, team] = await Promise.all([
    learnMessages(locale),
    learnerWebMessages(locale),
    companyPriceMessages(locale),
    teamMessages(DEFAULT_LOCALE),
    teamMessages(locale),
  ]);

  // Words nobody translated yet show in English, since a public page with a blank title can't be built.
  return mergeMessages(learn, learnerWeb, prices, english, team);
}

/** The only words the public pages need in the browser. */
export async function getPublicMessages(locale: string) {
  const { companyPrices, teamMonth } = await getAllMessages(locale);
  return { companyPrices, teamMonth };
}
