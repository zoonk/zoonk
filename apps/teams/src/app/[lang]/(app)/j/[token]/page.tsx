import { SignInGate } from "@/components/app/sign-in-gate";
import { JoinForm } from "@/components/join/join-form";
import { LinkEnded } from "@/components/join/link-ended";
import { OtherAccount } from "@/components/join/other-account";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { MY_COMPANY_PATH } from "@/lib/company-paths";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { readJoinLink } from "@zoonk/core/teams/joining/ask-to-join";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/j/[token]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Title of the page a link in a group chat opens.",
      message: "Join your team",
    }),
  };
}

/** All it says to a stranger is whose link it is. */
async function Join({ params }: Pick<Props, "params">) {
  const { token } = await params;

  const [t, link, mine] = await Promise.all([
    getExtracted(),
    readJoinLink(token),
    getMyCompanies(),
  ]);

  if (!link) {
    const locale = await getAppLocale();
    return <LinkEnded loginHref={getLoginPath({ locale, next: MY_COMPANY_PATH })} />;
  }

  const { company, emailDomain, isKnown, otherDomain } = link;
  const title = t("Join {company}", { company: company.name });

  const toLogin = (domain: string | null) =>
    domain
      ? t({
          description:
            "On the page a company's link opens. {domain} is what the company's emails end with, such as finch.com.",
          message: "Log in with your {domain} email",
          values: { domain },
        })
      : t({
          description:
            "On the page a company's link opens, for a company whose emails can end with anything.",
          message: "Log in with the email you use at work",
        });

  if (!mine) {
    return (
      <SignInGate how={toLogin(emailDomain)} mark={<CompanyName {...company} />} title={title} />
    );
  }

  if (otherDomain) {
    return (
      <OtherAccount
        company={company}
        nextHref={getPathname({ href: `/j/${token}`, locale: await getAppLocale() })}
        signedInAs={mine.account.email}
        title={toLogin(otherDomain)}
      />
    );
  }

  return (
    <JoinForm
      company={company}
      email={mine.account.email}
      isKnown={isKnown}
      personName={mine.account.name}
      title={title}
      token={token}
    />
  );
}

export default function JoinPage({ params }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Join params={params} />
    </Suspense>
  );
}
