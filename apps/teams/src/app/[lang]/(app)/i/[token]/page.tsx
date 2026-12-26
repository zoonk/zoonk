import { InvitationScreen } from "@/components/join/invitation-screen";
import { LinkEnded } from "@/components/join/link-ended";
import { StepPage } from "@/components/steps/step-page";
import { MY_COMPANY_PATH, getCompanyPath, getWaitingPath } from "@/lib/company-paths";
import { readInvitation } from "@zoonk/core/teams/joining/invitation";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname, redirect } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/i/[token]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  // The address is a key, so it's never told to a page this one leads to.
  return { referrer: "no-referrer", title: t("Welcome") };
}

/** Opening it signs nobody in, since mail scanners open links too. The press does. */
async function Invitation({ params }: Pick<Props, "params">) {
  const { token } = await params;

  const [invitation, locale] = await Promise.all([readInvitation(token), getAppLocale()]);

  if (invitation.status === "in") {
    return redirect({ href: getCompanyPath(invitation.address), locale });
  }

  if (invitation.status === "waits") {
    return redirect({ href: getWaitingPath(invitation.companyId), locale });
  }

  if (invitation.status === "ended") {
    return <LinkEnded loginHref={getLoginPath({ locale, next: MY_COMPANY_PATH })} />;
  }

  return (
    <InvitationScreen
      company={invitation.company}
      loginHref={getLoginPath({ locale, next: `/i/${token}` })}
      name={invitation.name}
      pageHref={getPathname({ href: `/i/${token}`, locale })}
      signedInAs={invitation.signedInAs}
      startsOn={invitation.startsOn}
      token={token}
      waits={invitation.waits}
      who={invitation.who}
    />
  );
}

export default function InvitationPage({ params }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Invitation params={params} />
    </Suspense>
  );
}
