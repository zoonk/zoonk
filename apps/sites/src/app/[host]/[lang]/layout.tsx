import { getAllMessages } from "@/i18n/messages";
import { SiteProvider } from "@/lib/site-provider";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { Toaster } from "@zoonk/ui/components/toast";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { NextIntlClientProvider } from "next-intl";
import "../../globals.css";

export const ensureStatic = "shell";

export default async function RootLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  // A file this app lacks (`/sounds/x.wav`) skips the proxy and reads as a host and a language, which this refuses.
  const locale = await getAppLocale();

  return (
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <body className="font-sans antialiased">
        <Toaster />
        <NextIntlClientProvider
          locale={getFormattingLocale(locale)}
          messages={await getAllMessages(locale)}
          timeZone="UTC"
        >
          <SiteProvider>{children}</SiteProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

/** Next.js wants one value for each root parameter at build; a company's own host is drawn on its first visit. */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ host: "site", lang: locale }));
}
