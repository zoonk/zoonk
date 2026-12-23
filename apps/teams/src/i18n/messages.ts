import "server-only";
import { companyPriceMessages } from "@zoonk/company-prices/messages";
import { editorMessages } from "@zoonk/editor/messages";
import { learnMessages } from "@zoonk/learn/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerWebMessages } from "@zoonk/learner-web/messages";
import { playerMessages } from "@zoonk/player/messages";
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
  const [player, learn, learnerWeb, prices, editor, english, team] = await Promise.all([
    playerMessages(locale),
    learnMessages(locale),
    learnerWebMessages(locale),
    companyPriceMessages(locale),
    editorMessages(locale),
    teamMessages(DEFAULT_LOCALE),
    teamMessages(locale),
  ]);

  // Words nobody translated yet show in English, since a public page with a blank title can't be built.
  return mergeMessages(player, learn, learnerWeb, prices, editor, english, team);
}

/** The only words the public pages need in the browser. */
export async function getPublicMessages(locale: string) {
  const { companyPrices, teamMonth } = await getAllMessages(locale);
  return { companyPrices, teamMonth };
}
