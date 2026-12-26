import { NotFoundPage } from "@/components/not-found-page";
import { getAppLocale } from "@/i18n/locale";
import { routing } from "@/i18n/routing";
import { NotFoundDocument } from "@zoonk/ui/components/not-found-document";
import { type Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getExtracted } from "next-intl/server";
import "./globals.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** Its address has no language, so it's in the one the proxy read from the request, its title included. */
async function LocalizedNotFound() {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <div className="contents" lang={locale}>
      <title>{t("Page not found")}</title>
      <NextIntlClientProvider locale={locale} messages={{}}>
        <NotFoundPage />
      </NextIntlClientProvider>
    </div>
  );
}

export default function GlobalNotFound() {
  return (
    <NotFoundDocument lang={routing.defaultLocale}>
      <LocalizedNotFound />
    </NotFoundDocument>
  );
}
