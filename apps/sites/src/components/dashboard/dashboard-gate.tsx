import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { LogInIcon } from "lucide-react";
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
  /** Null while the company hasn't gone live, when its address says nothing about whose it is. */
  company: { color: string | null; logo: string | null; name: string } | null;
  loggedOut: boolean;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const loginHref = getLoginPath({ locale, next: "/dashboard" });

  const namedTitle =
    company &&
    (loggedOut
      ? t("Log in to manage {company}", { company: company.name })
      : t("Only the team of {company} can open this page", { company: company.name }));

  const title =
    namedTitle ??
    (loggedOut
      ? t("Log in")
      : t({
          description:
            "Title for someone logged in with an account that isn't on the team of the company whose page this is. The company isn't named, since it hasn't gone live yet.",
          message: "Only its team can open this page",
        }));

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center p-5">
      <Empty className="flex-none">
        <EmptyHeader>
          {company && (
            <EmptyMedia>
              <CompanyMark {...company} />
            </EmptyMedia>
          )}
          <EmptyTitle>
            <h1>{title}</h1>
          </EmptyTitle>
          {!loggedOut && (
            <EmptyDescription>
              {t("Ask an owner to invite you, or use the account they invited.")}
            </EmptyDescription>
          )}
        </EmptyHeader>
        <EmptyContent>
          {loggedOut ? (
            <PendingLink
              className={buttonVariants({ size: "lg" })}
              href={loginHref}
              icon={<LogInIcon aria-hidden="true" />}
            >
              {t("Log in")}
            </PendingLink>
          ) : (
            <UseAnotherAccount loginHref={loginHref} />
          )}
        </EmptyContent>
      </Empty>
    </main>
  );
}
