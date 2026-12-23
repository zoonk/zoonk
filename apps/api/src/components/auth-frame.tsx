import { BackLink, PageTopBar } from "@zoonk/ui/components/page-top";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

/** The way back to the app that sent the learner, in the shared page top's bar across the frame. */
async function AuthBackLink({
  appName = BRAND_NAME,
  appUrl,
  locale,
}: {
  appName?: string;
  appUrl: string | Promise<string>;
  locale?: SupportedLocale;
}) {
  const [t, href] = await Promise.all([getExtracted(locale ? { locale } : undefined), appUrl]);

  return (
    <BackLink
      aria-label={
        appName === BRAND_NAME
          ? t({
              description:
                'The link shows only the word "Zoonk", so keep "Zoonk" as a separate word, with no ending or particle attached.',
              message: "Back to Zoonk",
            })
          : t({
              description:
                "The link shows only the company's name, so keep {company} as a separate word, with no ending or particle attached.",
              message: "Back to {company}",
              values: { company: appName },
            })
      }
      href={href}
    >
      {appName}
    </BackLink>
  );
}

/** The page every screen this app shows a person sits in. */
export function AuthMain({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh w-full flex-col items-center px-4 pt-28 pb-0 [--page-dock:0px] [--page-gutter:--spacing(4)]">
      {children}
    </main>
  );
}

/**
 * The way back depends on which app sent the learner, so a static page streams it in after the form.
 * A page outside `auth/[locale]` has no language in its path, so it names the one it shows.
 */
export function AuthFrame({
  appName,
  appUrl,
  children,
  footer,
  locale,
  logo,
}: {
  /** Whose app that is, when it isn't Zoonk's own. */
  appName?: string;
  appUrl: string | Promise<string>;
  children: React.ReactNode;
  footer?: React.ReactNode;
  locale?: SupportedLocale;
  logo?: React.ReactNode;
}) {
  return (
    <>
      <div className="absolute inset-x-0 top-0 px-(--page-gutter) [--page-gutter:--spacing(4)]">
        <PageTopBar
          back={
            <Suspense fallback={null}>
              <AuthBackLink appName={appName} appUrl={appUrl} locale={locale} />
            </Suspense>
          }
        />
      </div>

      <div className="flex w-full max-w-[360px] flex-col items-center gap-6">
        {!footer && (logo ?? <ZoonkLogo className="size-8" />)}
        {children}
      </div>

      {footer}
    </>
  );
}
