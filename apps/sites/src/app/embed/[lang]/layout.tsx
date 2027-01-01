import { SiteMessages } from "@/i18n/site-messages/site-messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { HeldPressScript } from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { type Metadata } from "next";
import "../../base.css";
import "../../learner.css";

export const ensureStatic = "navigation";

/** The page around it is what a search engine shows. */
export const metadata: Metadata = { robots: { follow: false, index: false } };

/** A lesson inside someone else's page: nothing here knows who reads it, and every link leaves the article open. */
export default async function EmbedLayout({ children }: LayoutProps<"/embed/[lang]">) {
  const locale = await getAppLocale();

  return (
    // The held press script marks `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <base target="_blank" />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        <SiteMessages locale={locale}>{children}</SiteMessages>
        <HeldPressCommit />
      </body>
    </html>
  );
}

export function generateStaticParams() {
  return routing.locales.map((lang) => ({ lang }));
}
