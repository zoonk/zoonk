import { getAppLocale } from "@/i18n/locale";
import { routing } from "@/i18n/routing";
import { Analytics } from "@vercel/analytics/next";
import { HeldPressScript, KeepTypingScript } from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { BRANDS_URL } from "@zoonk/utils/url";
import { type Metadata, type Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import "../globals.css";

const CLIENT_NAMESPACES = ["bill", "websiteBox"] as const;

export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.map((lang) => ({ lang }));
}

export const metadata: Metadata = {
  metadataBase: new URL(BRANDS_URL),
  title: { default: "Zoonk for Brands", template: "%s | Zoonk for Brands" },
};

/** The on-screen keyboard shrinks the page instead of covering the box someone is typing in. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const [locale, messages] = await Promise.all([getAppLocale(), getMessages()]);

  return (
    <html className={FONT_VARIABLES} lang={locale}>
      <head>
        <KeepTypingScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        <NextIntlClientProvider
          messages={Object.fromEntries(CLIENT_NAMESPACES.map((name) => [name, messages[name]]))}
        >
          {children}
        </NextIntlClientProvider>
        <HeldPressCommit />
        <Analytics debug={false} />
      </body>
    </html>
  );
}
