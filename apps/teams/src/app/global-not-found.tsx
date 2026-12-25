import { NotFoundScreen } from "@/components/not-found-screen";
import { getRequestLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { type Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getExtracted } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";
import "./base.css";
import "./public-site.css";

// copied-on-purpose: Next reads this page from the app's own root, with no layout over it.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted({ locale: routing.defaultLocale });
  return { robots: { follow: false, index: false }, title: t("Page not found") };
}

async function LocalizedNotFound() {
  await connection();
  const locale = await getRequestLocale();

  return (
    <NextIntlClientProvider messages={{}}>
      <div className="contents" lang={locale}>
        <NotFoundScreen />
      </div>
    </NextIntlClientProvider>
  );
}

// copied-on-purpose: Next reads this page from the app's own root, with no layout over it.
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
