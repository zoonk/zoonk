import { SitePalette } from "@/components/site-palette";
import { getAllMessages } from "@/i18n/messages";
import {
  getCompanySite,
  getSiteLanguages,
  keepToSiteLanguages,
  readSitePage,
  toCompany,
} from "@/lib/site";
import { SiteProvider } from "@/lib/site-provider";
import { getDashboardHref } from "@zoonk/core/brands/sites/dashboard-link";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { AuthChangeReload } from "@zoonk/learner-web/components/app-shell/auth-change-reload";
import { LearnerSummarySync } from "@zoonk/learner-web/components/app-shell/learner-summary-sync";
import { SignedInHintScript } from "@zoonk/learner-web/components/app-shell/signed-in-hint-script";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";
import { MainSpeechProvider } from "@zoonk/learner-web/components/speech/main-speech-provider";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { RefreshStalePages } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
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
import { getFormattingLocale } from "@zoonk/utils/locale";
import { timeZoneCookieScript } from "@zoonk/utils/time-zone-cookie-script";
import { type Metadata, type Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { host } from "next/root-params";
import { Suspense } from "react";
import "../../globals.css";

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

async function SiteFrame({ children }: { children: React.ReactNode }) {
  const [site, segment] = await Promise.all([getCompanySite(), host()]);

  if (segment !== "site") {
    notFound();
  }

  await keepToSiteLanguages(site);
  const { news, products } = await readSitePage(site);

  const pages = [
    ...(products.length > 0 ? (["products"] as const) : []),
    ...(news.length > 0 ? (["news"] as const) : []),
  ];

  return (
    <SiteProvider
      company={{
        ...toCompany(site),
        dashboardHref: getDashboardHref(site.slug),
        languages: getSiteLanguages(site),
        pages: site.claimed ? pages : [],
      }}
    >
      <MainLearnProvider>
        <MainSpeechProvider>{children}</MainSpeechProvider>
        {site.state === "ready" && <SitePalette companySlug={site.slug} />}
      </MainLearnProvider>
    </SiteProvider>
  );
}

export default async function RootLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  // A file this app lacks (`/sounds/x.wav`) skips the proxy and reads as a host and a language, which this refuses.
  const locale = await getAppLocale();

  return (
    // The hint and sidebar scripts mark `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <InlineScript script={timeZoneCookieScript(["/today", "/session"])} />
        <SidebarStateScript />
        <KeepTypingScript />
        <PendingLinkScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        <Toaster />
        <NextIntlClientProvider
          locale={getFormattingLocale(locale)}
          messages={await getAllMessages(locale)}
          timeZone="UTC"
        >
          <Suspense>
            <SiteFrame>{children}</SiteFrame>
          </Suspense>
        </NextIntlClientProvider>
        <AuthChangeReload />
        <HeldPressCommit />
        <Suspense fallback={null}>
          <LearnerSummarySync />
          <RefreshStalePages />
        </Suspense>
      </body>
    </html>
  );
}

/** Every company's pages share this one value; the proxy puts it in the path. */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ host: "site", lang: locale }));
}
