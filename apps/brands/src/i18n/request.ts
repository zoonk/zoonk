import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { getMessages } from "./messages";
import { LOCALE_HEADER, routing } from "./routing";

/** The global not-found page has no `[lang]`, so it reads the proxy's header instead. */
async function getRequestedLocale() {
  const fromRoute = await lang();

  if (fromRoute) {
    return fromRoute;
  }

  const requestHeaders = await headers();
  return requestHeaders.get(LOCALE_HEADER) ?? routing.defaultLocale;
}

export default getRequestConfig(async ({ locale: asked }) => {
  const locale = asked ?? (await getRequestedLocale());

  // A file this app lacks (`/x.txt`) skips the proxy and reads as a language.
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  return { locale, messages: await getMessages(locale), timeZone: "UTC" };
});
