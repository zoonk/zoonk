import { BackLink, PageTopBar } from "@zoonk/ui/components/page-top";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";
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

/**
 * The way back depends on which app sent the learner, so a static page streams it in after the form.
 * A page outside `auth/[locale]` has no language in its path, so it names the one it shows.
 */
export function AuthFrame({
  appName,
  appUrl,
  centered = false,
  children,
  footer,
  locale,
  logo,
}: {
  /** Whose app that is, when it isn't Zoonk's own. */
  appName?: string;
  appUrl: string | Promise<string>;
  /** The content in the middle of the screen, for one with nothing to fill in. */
  centered?: boolean;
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

      <div
        className={cn(
          "flex w-full max-w-[360px] flex-col items-center gap-6",
          footer && "flex-1",
          // By the screen's height alone, so a note over the bar moves nothing: `11rem` is the page's top room and half of a short content.
          centered && "mt-[max(0px,calc(50dvh-11rem))]",
        )}
      >
        {logo ?? (!footer && <ZoonkLogo className="size-8" />)}
        {children}
      </div>

      {footer}
    </>
  );
}
