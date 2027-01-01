import { getAllMessages } from "@/i18n/messages";
import { editorMessages } from "@zoonk/editor/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { isJsonObject } from "@zoonk/utils/json";
import { getFormattingLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { getRequestConfig } from "next-intl/server";
import { headers } from "next/headers";
import { lang } from "next/root-params";

export default getRequestConfig(async () => {
  const request = await headers();

  const locale = getSupportedLocaleFromLanguage(
    request.get("X-NEXT-INTL-LOCALE") ?? (await lang()),
  );

  const studio: unknown = await import(`../messages/${locale}.po`);

  if (!isJsonObject(studio) || !isJsonObject(studio.default)) {
    throw new Error(`No studio messages for ${locale}`);
  }

  return {
    locale: getFormattingLocale(locale),
    messages: mergeMessages(
      await getAllMessages(locale),
      await editorMessages(locale),
      studio.default,
    ),
    timeZone: "UTC",
  };
});
