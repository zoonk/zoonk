import "server-only";
import { editorMessages } from "@zoonk/editor/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerAppMessages } from "@zoonk/learner-web/messages";
import { readCatalog } from "@zoonk/utils/message-catalog";

async function siteMessages(locale: string) {
  return readCatalog(await import(`../../messages/${locale}.po`), `site messages for "${locale}"`);
}

export async function getAllMessages(locale: string) {
  const catalogs = await Promise.all([
    learnerAppMessages(locale),
    editorMessages(locale),
    siteMessages(locale),
  ]);

  return mergeMessages(...catalogs);
}
