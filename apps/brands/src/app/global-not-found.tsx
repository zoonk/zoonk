import { NotFoundPage } from "@/components/not-found-page";
import { getAppLocale } from "@/i18n/locale";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { type Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getExtracted } from "next-intl/server";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Page not found") };
}

export default async function GlobalNotFound() {
  const locale = await getAppLocale();

  return (
    <html className={FONT_VARIABLES} lang={locale}>
      <body className="font-sans antialiased">
        <NextIntlClientProvider messages={{}}>
          <NotFoundPage />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
