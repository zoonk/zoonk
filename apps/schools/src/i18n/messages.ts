import "server-only";
import { learnMessages } from "@zoonk/learn/messages";
import { createMessageCache, mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerWebMessages } from "@zoonk/learner-web/messages";
import { playerMessages } from "@zoonk/player/messages";
import { isJsonObject } from "@zoonk/utils/json";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";

async function schoolMessages(locale: string): Promise<Record<string, unknown>> {
  const translations: unknown = await import(`../../messages/${locale}.po`);

  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`Could not load the schools app's messages for locale "${locale}".`);
  }

  return translations.default;
}

async function loadAllMessages(locale: string) {
  const [player, learn, learnerWeb, english, school] = await Promise.all([
    playerMessages(locale),
    learnMessages(locale),
    learnerWebMessages(locale),
    schoolMessages(DEFAULT_LOCALE),
    schoolMessages(locale),
  ]);

  // Words nobody translated yet show in English, since a public page with a blank title can't be built.
  return mergeMessages(player, learn, learnerWeb, english, school);
}

const mergeOnce = createMessageCache();

export function getAllMessages(locale: string) {
  return mergeOnce(locale, () => loadAllMessages(locale));
}

/** The only words the public pages need in the browser. */
export async function getPublicMessages(locale: string) {
  const { prices } = await getAllMessages(locale);
  return { prices };
}
