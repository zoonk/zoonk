import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { getExtracted } from "next-intl/server";
import { UseAnotherAccount } from "./use-another-account";

/**
 * What someone who isn't on the team gets, whole page: a way to log in, or, already logged in, a way
 * to use their work account instead.
 */
export async function DashboardGate({
  company,
  loggedOut,
}: {
  company: { color: string | null; logo: string | null; name: string };
  loggedOut: boolean;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const loginHref = getLoginPath({ locale, next: "/dashboard" });

  return (
    <StepScreen
      actions={
        loggedOut ? (
          <EnterLink className="grow lg:grow-0" href={loginHref} link={PendingLink} size="lg">
            {t("Log in")}
          </EnterLink>
        ) : (
          <UseAnotherAccount className="grow lg:grow-0" loginHref={loginHref} variant="default" />
        )
      }
      line={!loggedOut && t("Ask an owner to invite you, or use the account they invited.")}
      mark={<CompanyMark className="size-8" {...company} />}
      title={
        loggedOut
          ? t("Log in to manage {company}", { company: company.name })
          : t("Only the team of {company} can open this page", { company: company.name })
      }
    />
  );
}
