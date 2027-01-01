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

async function studioMessages(locale: string) {
  return readMessages(await import(`../messages/${locale}.po`));
}

/** The schools' screens are that app's own. A word nobody translated yet shows in English, as it does there. */
async function schoolMessages(locale: string) {
  return readMessages(await import(`../../../../apps/schools/messages/${locale}.po`));
}

export default getRequestConfig(async ({ locale: asked }) => {
  const request = await headers();

  const locale = getSupportedLocaleFromLanguage(
    asked ?? request.get("X-NEXT-INTL-LOCALE") ?? (await lang()),
  );

  const [english, schools, studio] = await Promise.all([
    schoolMessages(DEFAULT_LOCALE),
    schoolMessages(locale),
    studioMessages(locale),
  ]);

  return {
    locale: getFormattingLocale(locale),
    messages: mergeMessages(
      english,
      schools,
      await getAllMessages(locale),
      await editorMessages(locale),
      studio,
    ),
    timeZone: "UTC",
  };
});
