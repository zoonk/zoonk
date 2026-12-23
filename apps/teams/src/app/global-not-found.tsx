import { NotFoundScreen } from "@/components/not-found-screen";
import { LOCALE_HEADER, routing } from "@zoonk/learner-web/i18n/routing";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { type Metadata } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getExtracted } from "next-intl/server";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import "./base.css";
import "./public-site.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted({ locale: routing.defaultLocale });
  return { robots: { follow: false, index: false }, title: t("Page not found") };
}

async function LocalizedNotFound() {
  await connection();
  const requestHeaders = await headers();
  const requested = requestHeaders.get(LOCALE_HEADER);
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;

  return (
    <NextIntlClientProvider messages={{}}>
      <div className="contents" lang={locale}>
        <NotFoundScreen />
      </div>
    </NextIntlClientProvider>
  );
}

export default function GlobalNotFound() {
  return (
    <html className={FONT_VARIABLES} lang={routing.defaultLocale}>
      <body className="font-sans antialiased">
        <Suspense fallback={<div className="min-h-dvh" />}>
          <LocalizedNotFound />
        </Suspense>
      </body>
    </html>
  );
}
