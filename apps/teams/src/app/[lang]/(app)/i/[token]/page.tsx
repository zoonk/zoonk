import { InvitationScreen } from "@/components/join/invitation-screen";
import { AlreadyIn, LinkEnded } from "@/components/join/link-ended";
import { OldInvitation } from "@/components/join/old-invitation";
import { OtherAccount } from "@/components/join/other-account";
import { StepPage } from "@/components/steps/step-page";
import {
  MY_COMPANY_PATH,
  NEXT_PARAM,
  getCompanyPath,
  getPathNext,
  getWaitingPath,
} from "@/lib/company-paths";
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
async function Invitation({ params, searchParams }: Props) {
  const [{ token }, query] = await Promise.all([params, searchParams]);
  const asked = query[NEXT_PARAM];
  const next = typeof asked === "string" ? asked : undefined;
  const here = `/i/${token}${next ? `?${NEXT_PARAM}=${encodeURIComponent(next)}` : ""}`;

  const locale = await getAppLocale();
  const invitation = await readInvitation(token, locale);

  if (invitation.status === "in") {
    return redirect({
      href: getPathNext(invitation.address, next ?? getCompanyPath(invitation.address)),
      locale,
    });
  }

  if (invitation.status === "waits") {
    return redirect({ href: getWaitingPath(invitation.companyId), locale });
  }

  if (invitation.status === "old") {
    return invitation.isIn ? (
      <AlreadyIn loginHref={getLoginPath({ locale, next: MY_COMPANY_PATH })} />
    ) : (
      <OldInvitation isNewer={invitation.isNewer} token={token} />
    );
  }

  if (invitation.status === "ended") {
    return <LinkEnded loginHref={getLoginPath({ locale, next: MY_COMPANY_PATH })} />;
  }

  const { company, otherAccount } = invitation;

  if (otherAccount) {
    const t = await getExtracted();

    return (
      <OtherAccount
        company={company}
        nextHref={getPathname({ href: here, locale })}
        signedInAs={otherAccount.signedInAs}
        title={t({
          description:
            "Title for somebody who opens an invitation while logged in with another email. {email} is the one it was sent to.",
          message: "This invitation is for {email}",
          values: { email: otherAccount.isFor },
        })}
      />
    );
  }

  return (
    <InvitationScreen
      company={company}
      loginHref={getLoginPath({ locale, next: here })}
      name={invitation.name}
      next={next}
      startsOn={invitation.startsOn}
      token={token}
      waits={invitation.waits}
      who={invitation.who}
    />
  );
}

export default function InvitationPage(props: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Invitation {...props} />
    </Suspense>
  );
}
