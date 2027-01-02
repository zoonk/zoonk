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

function readMessages(messages: unknown): Record<string, unknown> {
  if (!isJsonObject(messages) || !isJsonObject(messages.default)) {
    throw new Error("The studio found no messages in a catalog");
  }

  return messages.default;
}

/** Words only the schools' or the teams' app has. Those nobody translated yet show in English, as they do there. */
async function appMessages(locale: string) {
  const [schools, teams] = await Promise.all([
    import(`../../../../apps/schools/messages/${locale}.po`),
    import(`../../../../apps/teams/messages/${locale}.po`),
  ]);

  return mergeMessages(readMessages(teams), readMessages(schools));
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
    import(`../messages/${locale}.po`).then(readMessages),
  ]);

  return {
    locale: getFormattingLocale(locale),
    messages: mergeMessages(english, apps, main, editor, studio),
    timeZone: "UTC",
  };
});
