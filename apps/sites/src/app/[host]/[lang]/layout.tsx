import { getAllMessages } from "@/i18n/messages";
import { SiteProvider } from "@/lib/site-provider";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { AuthChangeReload } from "@zoonk/learner-web/components/learner/auth-change-reload";
import { LearnerSummarySync } from "@zoonk/learner-web/components/learner/learner-summary-sync";
import { SignedInHintScript } from "@zoonk/learner-web/components/learner/signed-in-hint-script";
import { UsageNoticeScript } from "@zoonk/learner-web/components/usage-data/usage-notice-script";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { Toaster } from "@zoonk/ui/components/toast";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { NextIntlClientProvider } from "next-intl";
import Image from "next/image";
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

  const color = site.color ?? undefined;

  return (
    <SiteProvider>
      <header className="flex h-14 items-center border-b px-5">
        <Link className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold" href="/">
          {site.logo ? (
            <Image
              alt=""
              className="size-7 rounded-lg object-contain"
              height={28}
              preload
              src={site.logo}
              unoptimized
              width={28}
            />
          ) : (
            <span
              aria-hidden
              className="bg-muted grid size-7 shrink-0 place-items-center rounded-lg border-2"
              style={{ borderColor: color }}
            >
              {site.name[0]}
            </span>
          )}
          <span className="truncate">{site.name}</span>
        </Link>
      </header>
      {children}
    </SiteProvider>
  );
}

export default async function RootLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  // A file this app lacks (`/sounds/x.wav`) skips the proxy and reads as a host and a language, which this refuses.
  const locale = await getAppLocale();

  return (
    <html className={FONT_VARIABLES} lang={locale} suppressHydrationWarning>
      <head>
        <SignedInHintScript />
        <UsageNoticeScript />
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
