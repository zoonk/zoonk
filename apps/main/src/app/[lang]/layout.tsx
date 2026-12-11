import { MainFeedbackProvider } from "@/components/feedback/main-feedback-provider";
import { MainSpeechProvider } from "@/components/speech/main-speech-provider";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { routing } from "@/i18n/routing";
import { RefreshStalePages } from "@/lib/http/refresh-stale-pages";
import { getShareCardImage } from "@/lib/metadata/share-card-image";
import {
  HeldPressScript,
  KeepTypingScript,
  PendingLinkScript,
} from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { SidebarStateScript } from "@zoonk/ui/components/sidebar";
import { TimeZoneCookieScript } from "@zoonk/ui/components/time-zone-cookie-script";
import { Toaster } from "@zoonk/ui/components/toast";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { PageStyles, PageStylesRoot } from "@zoonk/ui/page-styles/page-styles-root";
import { getBaseUrl } from "@zoonk/utils/origin";
import { type Metadata, type Viewport } from "next";
import { lang } from "next/root-params";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { type ReactNode, Suspense } from "react";
import { AccountDeletedToast } from "./account-deleted-toast";
import { AppAnalytics } from "./app-analytics";
import { AppCommandPalette } from "./app-command-palette";
import { AppKeyboardShortcuts } from "./app-keyboard-shortcuts";
import { AuthChangeReload } from "./auth-change-reload";
import { LearnerSummarySync } from "./learner-summary-sync";
import { PaletteRequestReset } from "./palette-request-reset";
import { SignedInHintScript } from "./signed-in-hint-script";
import { UsageNoticeScript } from "./usage-notice-script";
import "#dev-styles";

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
        ["host", "www.zoonk.com"],
        ["next-action", null],
        ["rsc", null],
        ["x-vercel-ip-country", null],
        ["x-vercel-ip-timezone", null],
      ],
      params: {
        attemptId: "sample",
        blockId: "sample",
        brandSlug: "sample",
        chapterId: "sample",
        chapterSlug: "sample",
        code: "sample",
        conversationId: "sample",
        courseId: "sample",
        courseSlug: "sample",
        goalId: "sample",
        lang: "en",
        lessonId: "sample",
        lessonSlug: "sample",
        patternId: "sample",
        planId: "sample",
        planItemId: "sample",
        question: "sample",
        subject: "sample",
        testOutId: "sample",
      },
      searchParams: {
        again: null,
        answer: null,
        at: null,
        block: null,
        blockId: null,
        day: null,
        draft: null,
        error: null,
        from: null,
        goal: null,
        lesson: null,
        mock: null,
        mockId: null,
        mockPage: null,
        moved: null,
        next: null,
        period: null,
        plan: null,
        ref: null,
        session: null,
        skill: null,
        status: null,
        stop: null,
        stripe_checkout: null,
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
      <Suspense fallback={null}>
        <PaletteRequestReset />
      </Suspense>
      <AppCommandPalette />
      <AppKeyboardShortcuts />
    </>
  );
}

function ShellProviders({ children }: { children: ReactNode }) {
  return (
    <NuqsAdapter>
      <ClientMessagesProvider scope="shell">
        <MainFeedbackProvider>
          <MainSpeechProvider>{children}</MainSpeechProvider>
          <AppCommandPaletteSlot />
          <AccountDeletedToast />
        </MainFeedbackProvider>
      </ClientMessagesProvider>
    </NuqsAdapter>
  );
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await lang();

  return (
    // The hint, usage notice and sidebar scripts mark `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <TimeZoneCookieScript />
        <UsageNoticeScript />
        <SidebarStateScript />
        <KeepTypingScript />
        <PendingLinkScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        <PageStylesRoot>
          <PageStyles file="[lang]/layout.tsx" />
          {/* First, so the toast region listens before any page's first effects add a toast (the
              confirmation of a deleted account, shown as the home page loads). */}
          <Toaster />
          <ShellProviders>{children}</ShellProviders>
          <AuthChangeReload />
          <HeldPressCommit />
          <Suspense fallback={null}>
            <LearnerSummarySync />
            <RefreshStalePages />
          </Suspense>
          <AppAnalytics locale={locale} />
        </PageStylesRoot>
      </body>
    </html>
  );
}

export function generateStaticParams() {
  return routing.locales.map((language) => ({ lang: language }));
}
