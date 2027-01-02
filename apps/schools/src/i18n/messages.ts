import "server-only";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerAppMessages } from "@zoonk/learner-web/messages";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { readCatalog } from "@zoonk/utils/message-catalog";

async function schoolMessages(locale: string) {
  return readCatalog(
    await import(`../../messages/${locale}.po`),
    `the schools app's messages for "${locale}"`,
  );
}

export async function getAllMessages(locale: string) {
  const catalogs = await Promise.all([
    learnerAppMessages(locale),
    // Words nobody translated yet show in English, since a public page with a blank title can't be built.
    schoolMessages(DEFAULT_LOCALE),
    schoolMessages(locale),
  ]);

  return mergeMessages(...catalogs);
}

/** The only words the public pages need in the browser. */
export async function getPublicMessages(locale: string) {
  const { prices } = await getAllMessages(locale);
  return { prices };
}
