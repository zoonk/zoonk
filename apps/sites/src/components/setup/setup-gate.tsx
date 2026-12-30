import { LearnerDocumentLink } from "@zoonk/learner-web/components/learner-document-link";
import { UseAnotherAccount } from "@zoonk/learner-web/components/use-another-account";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { QUIET_ACTION_LINK_CLASS } from "@zoonk/ui/components/quiet-action";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { getExtracted } from "next-intl/server";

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
          <Link className={QUIET_ACTION_LINK_CLASS} href="/claim">
            {t("Show it’s your website")}
          </Link>
          {loggedOut ? (
            <LearnerDocumentLink href={loginHref}>{t("Log in")}</LearnerDocumentLink>
          ) : (
            <UseAnotherAccount loginHref={loginHref} />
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
