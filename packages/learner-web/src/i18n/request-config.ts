import { getFormattingLocale } from "@zoonk/utils/locale";
import { hasLocale } from "next-intl";
import { type GetRequestConfigParams, type RequestConfig } from "next-intl/server";
// oxlint-disable-next-line eslint/no-restricted-imports -- An unknown language fails in the root layout, above any page that could draw NotFoundPage.
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { routing } from "./routing";

type LoadMessages = (locale: string) => Promise<Record<string, unknown>>;

/**
 * next-intl's settings for a request, with the app's own catalogs merged into the shared ones by
 * `loadMessages`. The page for a missing address has no `[lang]`: `readLanguage` names its language,
 * and without one it's the default's.
 */
export function createRequestConfig(
  loadMessages: LoadMessages,
  readLanguage?: () => Promise<string>,
) {
  return async ({ locale: overrideLocale }: GetRequestConfigParams): Promise<RequestConfig> => {
    const locale = hasLocale(routing.locales, overrideLocale)
      ? overrideLocale
      : ((await lang()) ?? (await readLanguage?.()) ?? routing.defaultLocale);

    if (!hasLocale(routing.locales, locale)) {
      notFound();
    }

    // Every learner date names its zone; anything left unzoned draws alike on the server and in the browser.
    return {
      locale: getFormattingLocale(locale),
      messages: await loadMessages(locale),
      timeZone: "UTC",
    };
  };
}
