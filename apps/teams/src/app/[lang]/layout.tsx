import { routing } from "@zoonk/learner-web/i18n/routing";
import {
  HeldPressScript,
  KeepTypingScript,
  PendingLinkScript,
} from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { getBaseUrl } from "@zoonk/utils/origin";
import { type Metadata, type Viewport } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import "../base.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  const name = t({
    description: "The product's name. Zoonk is the company's name and stays as it is.",
    message: "Zoonk for Teams",
  });

  return {
    metadataBase: new URL(getBaseUrl()),
    title: { default: name, template: `%s | ${name}` },
  };
}

/** The on-screen keyboard shrinks the page instead of covering the box someone is typing in. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await lang();

  return (
    // The head's scripts mark `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <KeepTypingScript />
        <PendingLinkScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        {children}
        <HeldPressCommit />
      </body>
    </html>
  );
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ lang: locale }));
}
