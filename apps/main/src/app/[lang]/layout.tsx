import { MainLearnerSite } from "@/components/learn/main-learner-site";
import { AppBannerScript } from "@/components/marketing/app-download/app-banner-script";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { getShareCardImage } from "@/lib/metadata/share-card-image";
import { LearnerFeedbackProvider } from "@zoonk/learner-web/components/feedback/learner-feedback-provider";
import { InPageLinkHistory } from "@zoonk/learner-web/components/in-page-link-history";
import { AuthChangeReload } from "@zoonk/learner-web/components/learner/auth-change-reload";
import { LearnerSummarySync } from "@zoonk/learner-web/components/learner/learner-summary-sync";
import { SignedInHintScript } from "@zoonk/learner-web/components/learner/signed-in-hint-script";
import { LearnerSpeechProvider } from "@zoonk/learner-web/components/speech/learner-speech-provider";
import { UsageNoticeScript } from "@zoonk/learner-web/components/usage-data/usage-notice-script";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { RefreshStalePages } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import { RenamedEntries } from "@zoonk/learner-web/onboarding/renamed-entries";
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
import { getBaseUrl } from "@zoonk/utils/origin";
import { timeZoneCookieScript } from "@zoonk/utils/time-zone-cookie-script";
import { type Metadata, type Viewport } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { AccountDeletedToast } from "./account-deleted-toast";
import { AppAnalytics } from "./app-analytics";
import { AppCommandPalette } from "./app-command-palette";
import { AppKeyboardShortcuts } from "./app-keyboard-shortcuts";
import { PaletteRequestReset } from "./palette-request-reset";
import "../base.css";

export const ensureStatic = "shell";

export const instant = {
  unstable_samples: [
    {
      cookies: [
        { name: "__Secure-better-auth.session_token", value: null },
        { name: "better-auth.session_token", value: null },
        { name: "tz", value: null },
        { name: "ZOONK_USAGE_DATA", value: null },
      ],
      headers: [
        ["accept-language", null],
        ["authorization", null],
        ["host", "www.zoonk.com"],
        ["next-action", null],
        ["rsc", null],
        ["x-vercel-ip-country", null],
        ["x-vercel-ip-timezone", null],
        // Every session read looks for it, and zoonk.com never has it.
        ["x-zoonk-site", null],
      ],
      params: {
        attemptId: "sample",
        batchId: "sample",
        blockId: "sample",
        brandSlug: "sample",
        chapterId: "sample",
        chapterSlug: "sample",
        code: "sample",
        conversationId: "sample",
        courseId: "sample",
        courseSlug: "sample",
        goalId: "sample",
        id: "sample",
        invitationId: "sample",
        lang: "en",
        lessonId: "sample",
        lessonSlug: "sample",
        place: "sample",
        planId: "sample",
        planItemId: "sample",
        projectId: "sample",
        question: "sample",
        requestId: "sample",
        skillId: "sample",
        skillTestId: "sample",
        slug: "sample",
        subject: "sample",
        testOutId: "sample",
        username: "sample",
      },
      searchParams: {
        access: null,
        again: null,
        answer: null,
        at: null,
        block: null,
        blockId: null,
        chapterId: null,
        course: null,
        day: null,
        draft: null,
        error: null,
        focus: null,
        from: null,
        goal: null,
        goalId: null,
        job: null,
        kind: null,
        language: null,
        lesson: null,
        level: null,
        mock: null,
        mockId: null,
        mockPage: null,
        moved: null,
        next: null,
        offset: null,
        period: null,
        plan: null,
        ref: null,
        review: null,
        run: null,
        scenarioId: null,
        session: null,
        skill: null,
        stage: null,
        status: null,
        stop: null,
        stripe_checkout: null,
        tailor: null,
        task: null,
        token: null,
        user_code: null,
        view: null,
      },
    },
  ],
};

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang: locale } = await params;

  return {
    metadataBase: new URL(getBaseUrl()),
    openGraph: { images: [getShareCardImage({ alt: "Zoonk", href: "/share-card", locale })] },
    title: { default: "Zoonk", template: "%s | Zoonk" },
  };
}

/** Browsers let the on-screen keyboard cover the page; this shrinks the page instead, so a screen's action bar stays above it. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

/** The reset comes first, so a commit that changes the page and mounts the palette drops the old request first. */
function AppCommandPaletteSlot() {
  return (
    <>
      <AfterHydration>
        <PaletteRequestReset />
      </AfterHydration>
      <AppCommandPalette />
      <AppKeyboardShortcuts />
    </>
  );
}

function SiteProviders({ children }: { children: React.ReactNode }) {
  return (
    <LearnerFeedbackProvider>
      <MainLearnerSite>{children}</MainLearnerSite>
    </LearnerFeedbackProvider>
  );
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const [t, locale] = await Promise.all([getExtracted(), lang()]);

  return (
    // The hint, usage notice and sidebar scripts mark `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <InlineScript script={timeZoneCookieScript(["/learn", "/session"])} />
        <UsageNoticeScript />
        <AppBannerScript />
        <SidebarStateScript />
        <KeepTypingScript />
        <PendingLinkScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        {/* First, so the toast region listens before any page's first effects add a toast (the
            confirmation of a deleted account, shown as the home page loads). */}
        <Toaster
          closeLabel={t("Close")}
          label={t({
            description:
              "What a screen reader calls the place on every page where short messages show, such as “Saved.”",
            message: "Notifications",
          })}
        />
        <NuqsAdapter>
          <ClientMessagesProvider scope="shell">
            <SiteProviders>
              <LearnerSpeechProvider>{children}</LearnerSpeechProvider>
              <AppCommandPaletteSlot />
              <AccountDeletedToast />
            </SiteProviders>
          </ClientMessagesProvider>
        </NuqsAdapter>
        <AuthChangeReload />
        <InPageLinkHistory />
        <HeldPressCommit />
        <AfterHydration>
          <LearnerSummarySync />
          <RefreshStalePages />
          <RenamedEntries />
        </AfterHydration>
        <AppAnalytics locale={locale} />
      </body>
    </html>
  );
}

export function generateStaticParams() {
  return routing.locales.map((language) => ({ lang: language }));
}
