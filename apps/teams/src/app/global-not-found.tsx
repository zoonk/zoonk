import { NotFoundScreen } from "@/components/not-found-screen";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { type Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getExtracted } from "next-intl/server";
import "./base.css";
import "./public-site.css";

// copied-on-purpose: Next reads this page from the app's own root, with no layout over it.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted({ locale: routing.defaultLocale });
  return { robots: { follow: false, index: false }, title: t("Page not found") };
}

/**
 * For an address no language is in, such as a file's or the API's, so it's in English and written
 * once. A page's own is `[lang]/missing`.
 */
// copied-on-purpose: Next reads this page from the app's own root, with no layout over it.
export default function GlobalNotFound() {
  return (
    <html className={FONT_VARIABLES} lang={routing.defaultLocale}>
      <body className="font-sans antialiased">
        <NextIntlClientProvider messages={{}}>
          <NotFoundScreen />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
