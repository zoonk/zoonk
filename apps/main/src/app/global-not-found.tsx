import { MainLearnerSite } from "@/components/learn/main-learner-site";
import { PublicNotFound } from "@/components/public/public-not-found";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { LearnerSummarySync } from "@zoonk/learner-web/components/learner/learner-summary-sync";
import { SignedInHintScript } from "@zoonk/learner-web/components/learner/signed-in-hint-script";
import { UsageNoticeScript } from "@zoonk/learner-web/components/usage-data/usage-notice-script";
import { getNotFoundLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { Suspense } from "react";
import "./base.css";
import "@/components/public/public-site.css";

export function generateMetadata() {
  return getNotFoundMetadata(routing.defaultLocale);
}

async function LocalizedNotFound() {
  const locale = await getNotFoundLocale();

  return (
    <ClientMessagesProvider scope="notFound">
      <div className="contents" lang={locale}>
        <MainLearnerSite>
          <PublicNotFound />
        </MainLearnerSite>
      </div>
    </ClientMessagesProvider>
  );
}

export default function GlobalNotFound() {
  return (
    <html className={FONT_VARIABLES} lang={routing.defaultLocale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <UsageNoticeScript />
      </head>
      <body className="font-sans antialiased">
        <Suspense fallback={<div className="min-h-dvh" />}>
          <LocalizedNotFound />
        </Suspense>
        <LearnerSummarySync />
      </body>
    </html>
  );
}
