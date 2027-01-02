import { PrivatePageScript } from "@/components/private-page-script";
import { SiteMessages } from "@/i18n/site-messages/site-messages";
import { InPageLinkHistory } from "@zoonk/learner-web/components/in-page-link-history";
import { AuthChangeReload } from "@zoonk/learner-web/components/learner/auth-change-reload";
import { LearnerSummarySync } from "@zoonk/learner-web/components/learner/learner-summary-sync";
import { SignedInHintScript } from "@zoonk/learner-web/components/learner/signed-in-hint-script";
import { UsageNoticeScript } from "@zoonk/learner-web/components/usage-data/usage-notice-script";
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
import { type SupportedLocale } from "@zoonk/utils/locale";
import { timeZoneCookieScript } from "@zoonk/utils/time-zone-cookie-script";
import { getExtracted } from "next-intl/server";
import "./base.css";
import "./site.css";

/** The document every page of a site shares, one no route matches included. */
export function SiteDocument({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: SupportedLocale;
}) {
  return (
    // The hint and sidebar scripts mark `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <UsageNoticeScript />
        <InlineScript script={timeZoneCookieScript(["/learn", "/session"])} />
        <SidebarStateScript />
        <KeepTypingScript />
        <PendingLinkScript />
        <PrivatePageScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}

/** What surrounds a page inside that document, in the page's language. */
export async function SiteBody({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: SupportedLocale;
}) {
  const t = await getExtracted();

  return (
    <>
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
    </>
  );
}
