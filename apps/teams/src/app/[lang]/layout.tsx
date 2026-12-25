import { AuthChangeReload } from "@zoonk/learner-web/components/learner/auth-change-reload";
import { SignedInHintScript } from "@zoonk/learner-web/components/learner/signed-in-hint-script";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { RefreshStalePages } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import { AfterHydration } from "@zoonk/ui/components/after-hydration";
import {
  HeldPressScript,
  KeepTypingScript,
  PendingLinkScript,
} from "@zoonk/ui/components/head-scripts";
import { HeldPressCommit } from "@zoonk/ui/components/held-press-commit";
import { InlineScript } from "@zoonk/ui/components/inline-script";
import { SidebarStateScript } from "@zoonk/ui/components/sidebar";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { getBaseUrl } from "@zoonk/utils/origin";
import { timeZoneCookieScript } from "@zoonk/utils/time-zone-cookie-script";
import { type Metadata, type Viewport } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import "../base.css";

/** Each link still loads its own page ahead. Without this, a server draws the shell they share for each of them too. */
export const ensureStatic = "shell";

/** What a page may read from a request, for the check `next dev` makes. No build of this app makes it. */
export const instant = {
  unstable_samples: [
    {
      cookies: [
        { name: "__Secure-better-auth.session_token", value: null },
        { name: "better-auth.session_token", value: null },
        { name: "teams-company", value: null },
        { name: "teams-inspector", value: null },
        { name: "tz", value: null },
      ],
      headers: [
        ["authorization", null],
        ["host", "teams.zoonk.com"],
        ["next-action", null],
        ["rsc", null],
        ["x-vercel-ip-timezone", null],
        // Every session read looks for it, and only a company's public page has it.
        ["x-zoonk-site", null],
      ],
      params: { lang: "en" },
      searchParams: {},
    },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  const name = t({
    description: "The product's name. Zoonk is the company's name and stays as it is.",
    message: "Zoonk for Teams",
  });

  return {
    metadataBase: new URL(getBaseUrl()),
    title: { default: name, template: `%s | ${name}` },
  };
}

/** The on-screen keyboard shrinks the page instead of covering the box someone is typing in. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

// copied-on-purpose: each app's root says which scripts its own head needs.
export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await lang();

  return (
    // The head's scripts mark `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <InlineScript script={timeZoneCookieScript()} />
        <SidebarStateScript />
        <KeepTypingScript />
        <PendingLinkScript />
        <HeldPressScript />
      </head>
      <body className="font-sans antialiased">
        {children}
        <AuthChangeReload />
        <HeldPressCommit />
        <AfterHydration>
          <RefreshStalePages />
        </AfterHydration>
      </body>
    </html>
  );
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ lang: locale }));
}
