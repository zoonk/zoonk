import { UseAnotherAccount } from "@zoonk/learner-web/components/use-another-account";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { getExtracted } from "next-intl/server";

const ACTION_CLASS = "grow lg:grow-0";

/**
 * What anyone who isn't on the team gets at the address of a company that hasn't gone live: a way to
 * log in, and one to show the website is theirs. It names the website, which they typed or know, and
 * nothing of what the team gave us.
 */
export async function SetupGate({ loggedOut, website }: { loggedOut: boolean; website: string }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const loginHref = getLoginPath({ locale, next: "/setup" });

  return (
    <StepScreen
      actions={
        <>
          <Link
            className={cn(buttonVariants({ size: "lg", variant: "outline" }), ACTION_CLASS)}
            href="/claim"
          >
            {t("Show it’s your website")}
          </Link>
          {loggedOut ? (
            <PendingLink
              className={cn(buttonVariants({ size: "lg" }), ACTION_CLASS)}
              href={loginHref}
            >
              {t("Log in")}
            </PendingLink>
          ) : (
            <UseAnotherAccount className={ACTION_CLASS} loginHref={loginHref} variant="default" />
          )}
        </>
      }
      line={!loggedOut && t("Ask an owner to invite you, or use the account they invited.")}
      title={
        loggedOut
          ? t({
              description:
                "Title where a company's team logs in to go on setting up its academy. {website} is like “acme.com”.",
              message: "Log in to go on with {website}",
              values: { website },
            })
          : t({
              description:
                "Title for someone logged in with an account that isn't on the team setting up a company's academy. {website} is like “acme.com”.",
              message: "Someone else is setting up {website}",
              values: { website },
            })
      }
    />
  );
}
