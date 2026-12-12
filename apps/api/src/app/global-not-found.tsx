import { AuthMain } from "@/components/auth-frame";
import { OpenZoonkScreen } from "@/components/open-zoonk-screen";
import { getBrowserLocale } from "@/i18n/locale";
import { PendingLinkScript } from "@zoonk/ui/components/head-scripts";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted({ locale: DEFAULT_LOCALE });
  return { robots: { follow: false, index: false }, title: t("Page not found") };
}

/** A URL no route matches names no language, so the page speaks the one the browser remembers or asks for. */
async function LocalizedNotFound() {
  const locale = await getBrowserLocale();
  const t = await getExtracted({ locale });

  return (
    <div className="contents" lang={locale}>
      <OpenZoonkScreen
        description={t("The link may be old or mistyped.")}
        locale={locale}
        title={t("This page isn't here")}
      />
    </div>
  );
}

/** The app's pages keep their root layouts under `auth/[locale]`, so a URL none matches needs its own document. */
export default function GlobalNotFound() {
  return (
    <html className={FONT_VARIABLES} lang={DEFAULT_LOCALE}>
      <head>
        <PendingLinkScript />
      </head>
      <body className="bg-background font-sans antialiased">
        <AuthMain>
          <Suspense fallback={null}>
            <LocalizedNotFound />
          </Suspense>
        </AuthMain>
      </body>
    </html>
  );
}
