import { getAllMessages } from "@/i18n/messages";
import { editorMessages } from "@zoonk/editor/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { isJsonObject } from "@zoonk/utils/json";
import {
  DEFAULT_LOCALE,
  getFormattingLocale,
  getSupportedLocaleFromLanguage,
} from "@zoonk/utils/locale";
import { getRequestConfig } from "next-intl/server";
import { headers } from "next/headers";
import { lang } from "next/root-params";

/** Words only the teams' app has. Those nobody translated yet show in English, as they do there. */
async function getTeamMessages(locale: string): Promise<Record<string, unknown>> {
  const translations: unknown = await import(`../../../../apps/teams/messages/${locale}.po`);

  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`No teams messages for ${locale}`);
  }

  return translations.default;
}

export default getRequestConfig(async () => {
  const request = await headers();

  const locale = getSupportedLocaleFromLanguage(
    request.get("X-NEXT-INTL-LOCALE") ?? (await lang()),
  );

  const studio: unknown = await import(`../messages/${locale}.po`);

  if (!isJsonObject(studio) || !isJsonObject(studio.default)) {
    throw new Error(`No studio messages for ${locale}`);
  }

  const [english, team, main, editor] = await Promise.all([
    getTeamMessages(DEFAULT_LOCALE),
    getTeamMessages(locale),
    getAllMessages(locale),
    editorMessages(locale),
  ]);

  return {
    locale: getFormattingLocale(locale),
    messages: mergeMessages(english, team, main, editor, studio.default),
    timeZone: "UTC",
  };
});
