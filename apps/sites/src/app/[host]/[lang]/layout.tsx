import { getAllMessages } from "@/i18n/messages";
import { SiteProvider } from "@/lib/site-provider";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { AuthChangeReload } from "@zoonk/learner-web/components/learner/auth-change-reload";
import { LearnerSummarySync } from "@zoonk/learner-web/components/learner/learner-summary-sync";
import { SignedInHintScript } from "@zoonk/learner-web/components/learner/signed-in-hint-script";
import { UsageNoticeScript } from "@zoonk/learner-web/components/usage-data/usage-notice-script";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import {
  HeldPressScript,
  KeepTypingScript,
  PendingLinkScript,
} from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { SidebarStateScript } from "@zoonk/ui/components/sidebar";
import { Toaster } from "@zoonk/ui/components/toast";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { NextIntlClientProvider } from "next-intl";
import { notFound } from "next/navigation";
import { host } from "next/root-params";
import { Suspense } from "react";
import "../../base.css";
import "../../site.css";

export const ensureStatic = "shell";

async function SiteFrame({ children }: { children: React.ReactNode }) {
  const [site, segment] = await Promise.all([getRequestSite(), host()]);

  if (!site || (segment !== "site" && site.hostname !== segment)) {
    notFound();
  }

  return <SiteProvider>{children}</SiteProvider>;
}

export default async function RootLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  // A file this app lacks (`/sounds/x.wav`) skips the proxy and reads as a host and a language, which this refuses.
  const locale = await getAppLocale();

  return (
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <UsageNoticeScript />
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
        <HeldPressCommit />
        <AuthChangeReload />
        <Suspense fallback={null}>
          <LearnerSummarySync />
        </Suspense>
      </body>
    </html>
  );
}

/** Next.js wants one value for each root parameter at build; a company's own host is drawn on its first visit. */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ host: "site", lang: locale }));
}
