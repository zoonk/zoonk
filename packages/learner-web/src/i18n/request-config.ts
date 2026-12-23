import { getFormattingLocale } from "@zoonk/utils/locale";
import { hasLocale } from "next-intl";
import { type GetRequestConfigParams, type RequestConfig } from "next-intl/server";
import { headers } from "next/headers";
// oxlint-disable-next-line eslint/no-restricted-imports -- An unknown language fails in the root layout, above any page that could draw NotFoundPage.
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { LOCALE_HEADER, routing } from "./routing";

/** The global not-found page has no `[lang]`, so it reads the proxy's header instead. */
async function getRouteLocale(): Promise<string> {
  const fromRoute = await lang();

  if (fromRoute) {
    return fromRoute;
  }

  const requestHeaders = await headers();
  return requestHeaders.get(LOCALE_HEADER) ?? routing.defaultLocale;
}

type LoadMessages = (locale: string) => Promise<Record<string, unknown>>;

/** next-intl's settings for a request, with the app's own catalogs merged into the shared ones by `loadMessages`. */
export function createRequestConfig(loadMessages: LoadMessages) {
  return async ({ locale: overrideLocale }: GetRequestConfigParams): Promise<RequestConfig> => {
    const locale = hasLocale(routing.locales, overrideLocale)
      ? overrideLocale
      : await getRouteLocale();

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
