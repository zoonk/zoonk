import { getAppLocale } from "@/i18n/locale";
import { routing } from "@/i18n/routing";
import {
  HeldPressScript,
  KeepTypingScript,
  PendingLinkScript,
} from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { PublicVisitCount } from "@zoonk/usage-data/visit-count";
import { BRANDS_URL } from "@zoonk/utils/url";
import { type Metadata, type Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getExtracted, getMessages } from "next-intl/server";
import "../globals.css";

const CLIENT_NAMESPACES = ["bill", "companyPrices", "websiteBox"] as const;

/** Every page is written at build, so the build fails on one that reads a request. */
export const ensureStatic = "navigation";

export function generateStaticParams() {
  return routing.locales.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  const name = t("Zoonk for Brands");

  return { metadataBase: new URL(BRANDS_URL), title: { default: name, template: `%s | ${name}` } };
}

/** The on-screen keyboard shrinks the page instead of covering the box someone is typing in. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const [locale, messages] = await Promise.all([getAppLocale(), getMessages()]);

  return (
    <html className={FONT_VARIABLES} lang={locale}>
      <head>
        <KeepTypingScript />
        <PendingLinkScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        <NextIntlClientProvider
          messages={Object.fromEntries(CLIENT_NAMESPACES.map((name) => [name, messages[name]]))}
        >
          {children}
        </NextIntlClientProvider>
        <HeldPressCommit />
        <PublicVisitCount />
      </body>
    </html>
  );
}
