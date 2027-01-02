import { getAllMessages } from "@/i18n/messages";
import { editorMessages } from "@zoonk/editor/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import {
  DEFAULT_LOCALE,
  getFormattingLocale,
  getSupportedLocaleFromLanguage,
} from "@zoonk/utils/locale";
import { readCatalog } from "@zoonk/utils/message-catalog";
import { getRequestConfig } from "next-intl/server";
import { headers } from "next/headers";
import { lang } from "next/root-params";

/** Words only the schools' or the teams' app has. Those nobody translated yet show in English, as they do there. */
async function appMessages(locale: string) {
  return mergeMessages(
    readCatalog(await import(`../../../../apps/teams/messages/${locale}.po`), "the teams' words"),
    readCatalog(
      await import(`../../../../apps/schools/messages/${locale}.po`),
      "the schools' words",
    ),
  );
}

async function studioMessages(locale: string) {
  return readCatalog(await import(`../messages/${locale}.po`), "the studio's words");
}

export default getRequestConfig(async ({ locale: asked }) => {
  const request = await headers();

  const locale = getSupportedLocaleFromLanguage(
    asked ?? request.get("X-NEXT-INTL-LOCALE") ?? (await lang()),
  );

  const [english, apps, main, editor, studio] = await Promise.all([
    appMessages(DEFAULT_LOCALE),
    appMessages(locale),
    getAllMessages(locale),
    editorMessages(locale),
    studioMessages(locale),
  ]);

  return {
    locale: getFormattingLocale(locale),
    messages: mergeMessages(english, apps, main, editor, studio),
    timeZone: "UTC",
  };
});
