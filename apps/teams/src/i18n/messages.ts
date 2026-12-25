import "server-only";
import { editorMessages } from "@zoonk/editor/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerAppMessages } from "@zoonk/learner-web/messages";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { readCatalog } from "@zoonk/utils/message-catalog";

async function teamMessages(locale: string) {
  return readCatalog(await import(`../../messages/${locale}.po`), `team messages for "${locale}"`);
}

export async function getAllMessages(locale: string) {
  const catalogs = await Promise.all([
    learnerAppMessages(locale),
    editorMessages(locale),
    // Words nobody translated yet show in English, since a public page with a blank title can't be built.
    teamMessages(DEFAULT_LOCALE),
    teamMessages(locale),
  ]);

  return mergeMessages(...catalogs);
}

export async function getPublicMessages(locale: string) {
  const { companyPrices, teamMonth } = await getAllMessages(locale);
  return { companyPrices, teamMonth };
}
