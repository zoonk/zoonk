import { PrivatePageScript } from "@/components/private-page-script";
import { SiteMessages } from "@/i18n/site-messages/site-messages";
import { toCompany } from "@/lib/site";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { InPageLinkHistory } from "@zoonk/learner-web/components/in-page-link-history";
import { AuthChangeReload } from "@zoonk/learner-web/components/learner/auth-change-reload";
import { LearnerSummarySync } from "@zoonk/learner-web/components/learner/learner-summary-sync";
import { SignedInHintScript } from "@zoonk/learner-web/components/learner/signed-in-hint-script";
import { UsageNoticeScript } from "@zoonk/learner-web/components/usage-data/usage-notice-script";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { AfterHydration } from "@zoonk/ui/components/after-hydration";
import {
  HeldPressScript,
  KeepTypingScript,
  PendingLinkScript,
} from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { InlineScript } from "@zoonk/ui/components/inline-script";
import { SidebarStateScript } from "@zoonk/ui/components/sidebar";
import { Toaster } from "@zoonk/ui/components/toast";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { timeZoneCookieScript } from "@zoonk/utils/time-zone-cookie-script";
import { type Metadata, type Viewport } from "next";
import { getExtracted } from "next-intl/server";
import "../../base.css";
import "../../site.css";

export const ensureStatic = "shell";

/** Browsers let the on-screen keyboard cover the page; this shrinks the page instead, so a screen's action bar stays above it. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

/** A page nobody has claimed never shows up in a search engine or a shared link's preview. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return { robots: { follow: false, index: false }, title: site?.name };
  }

  const { logo: icon } = toCompany(site);

  return {
    icons: icon ? { icon } : undefined,
    metadataBase: new URL(`https://${site.canonicalHost}`),
    openGraph: { siteName: site.name, type: "website" },
    title: { default: site.name, template: `%s | ${site.name}` },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  // A file this app lacks (`/sounds/x.wav`) skips the proxy and reads as a host and a language, which this refuses.
  const locale = await getAppLocale();
  const t = await getExtracted();

  return (
    // The hint and sidebar scripts mark `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <UsageNoticeScript />
        <InlineScript script={timeZoneCookieScript(["/today", "/session"])} />
        <SidebarStateScript />
        <KeepTypingScript />
        <PendingLinkScript />
        <PrivatePageScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        <Toaster
          closeLabel={t("Close")}
          label={t({
            description:
              "What a screen reader calls the place on every page where short messages show, such as “Saved.”",
            message: "Notifications",
          })}
        />
        <SiteMessages locale={locale}>{children}</SiteMessages>
        <HeldPressCommit />
        <AuthChangeReload />
        <InPageLinkHistory />
        <AfterHydration>
          <LearnerSummarySync />
        </AfterHydration>
      </body>
    </html>
  );
}

/** Every company's pages share this one value; the proxy puts it in the path. */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ host: "site", lang: locale }));
}
