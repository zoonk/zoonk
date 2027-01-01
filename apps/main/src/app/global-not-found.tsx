import { MainLearnerSite } from "@/components/learn/main-learner-site";
import { PublicNotFound } from "@/components/public/public-not-found";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { LearnerSummarySync } from "@zoonk/learner-web/components/learner/learner-summary-sync";
import { SignedInHintScript } from "@zoonk/learner-web/components/learner/signed-in-hint-script";
import { UsageNoticeScript } from "@zoonk/learner-web/components/usage-data/usage-notice-script";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import "./base.css";
import "@/components/public/public-site.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted({ locale: routing.defaultLocale });
  return { robots: { follow: false, index: false }, title: t("Page not found") };
}

/**
 * For an address no language is in, such as a file's or the API's, so it's in English and written
 * once: those are mostly programs looking for other sites' files. A page's own is `[lang]/missing`.
 */
export default function GlobalNotFound() {
  return (
    <html className={FONT_VARIABLES} lang={routing.defaultLocale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <UsageNoticeScript />
      </head>
      <body className="font-sans antialiased">
        <ClientMessagesProvider scope="notFound">
          <MainLearnerSite>
            <PublicNotFound />
          </MainLearnerSite>
        </ClientMessagesProvider>
        <LearnerSummarySync />
      </body>
    </html>
  );
}
