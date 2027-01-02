import { AuthChangeReload } from "@zoonk/learner-web/components/learner/auth-change-reload";
import { SignedInHintScript } from "@zoonk/learner-web/components/learner/signed-in-hint-script";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { RefreshStalePages } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import {
  HeldPressScript,
  KeepTypingScript,
  PendingLinkScript,
} from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { SidebarStateScript } from "@zoonk/ui/components/sidebar";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { getBaseUrl } from "@zoonk/utils/origin";
import { type Metadata, type Viewport } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import "../base.css";

export const ensureStatic = "shell";

/** What a page may read from a request. The build fails on one that reads a name missing here. */
// copied-on-purpose: Next reads this from the file without running it, so it can't come from an import.
export const instant = {
  unstable_samples: [
    {
      cookies: [
        { name: "__Secure-better-auth.session_token", value: null },
        { name: "better-auth.session_token", value: null },
        { name: "tz", value: null },
        // A child's or a family's own session, and the school someone had open last.
        { name: "__Host-zoonk-school", value: null },
        { name: "zoonk-current-school", value: null },
        // The classes that share this device.
        { name: "__Host-zoonk-school-classes", value: null },
      ],
      headers: [
        ["accept-language", null],
        ["host", "schools.zoonk.com"],
        // Better Auth reads these two with every session.
        ["next-action", null],
        ["rsc", null],
        // A new school's country.
        ["x-vercel-ip-country", null],
        ["x-vercel-ip-timezone", null],
        // Every session read looks for it, and only a company's site has it.
        ["x-zoonk-site", null],
        ["x-zoonk-message-link", null],
        ["x-zoonk-school-session", null],
      ],
      // Next.js reads this without running the file, so each id is written out.
      params: {
        absenceId: "00000000-0000-7000-8000-000000000000",
        assignmentId: "sample",
        classId: "00000000-0000-7000-8000-000000000000",
        classSubjectId: "00000000-0000-7000-8000-000000000000",
        code: "K7M2QP",
        courseId: "00000000-0000-7000-8000-000000000000",
        deliveryId: "00000000-0000-7000-8000-000000000000",
        enrollmentId: "00000000-0000-7000-8000-000000000000",
        importId: "00000000-0000-7000-8000-000000000000",
        itemId: "00000000-0000-7000-8000-000000000000",
        key: "math",
        lang: "en",
        lessonId: "00000000-0000-7000-8000-000000000000",
        part: "family",
        personId: "00000000-0000-7000-8000-000000000000",
        piece: "sheet",
        planId: "00000000-0000-7000-8000-000000000000",
        role: "teacher",
        roundId: "00000000-0000-7000-8000-000000000000",
        roundTestId: "00000000-0000-7000-8000-000000000000",
        schoolId: "00000000-0000-7000-8000-000000000000",
        skillId: "00000000-0000-7000-8000-000000000000",
        subjectId: "00000000-0000-7000-8000-000000000000",
        topicId: "00000000-0000-7000-8000-000000000000",
      },
      searchParams: {
        after: null,
        ask: null,
        asking: null,
        away: null,
        class: null,
        day: null,
        find: null,
        for: null,
        from: null,
        given: null,
        giving: null,
        grade: null,
        guess: null,
        in: null,
        item: null,
        kind: null,
        language: null,
        lesson: null,
        list: null,
        make: null,
        mine: null,
        month: null,
        name: null,
        path: null,
        place: null,
        plan: null,
        reads: null,
        school: null,
        show: null,
        skill: null,
        skip: null,
        slot: null,
        subject: null,
        task: null,
        term: null,
        test: null,
        text: null,
        town: null,
        university: null,
        week: null,
        welcome: null,
        who: null,
        why: null,
        year: null,
      },
    },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  const name = t({
    description: "The product's name. Zoonk is the company's name and stays as it is.",
    message: "Zoonk for Schools",
  });

  return {
    metadataBase: new URL(getBaseUrl()),
    title: { default: name, template: `%s | ${name}` },
  };
}

/** The on-screen keyboard shrinks the page instead of covering its action bar or the box someone is typing in. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await lang();

  return (
    // The hint and sidebar scripts mark `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <SidebarStateScript />
        <KeepTypingScript />
        <PendingLinkScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        {children}
        <AuthChangeReload />
        <HeldPressCommit />
        <Suspense fallback={null}>
          <RefreshStalePages />
        </Suspense>
      </body>
    </html>
  );
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ lang: locale }));
}
