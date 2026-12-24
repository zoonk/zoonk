import { InvitationScreen } from "@/components/join/invitation-screen";
import { LinkEnded } from "@/components/join/link-ended";
import { StepPage } from "@/components/steps/step-page";
import { MY_COMPANY_PATH, getCompanyPath } from "@/lib/company-paths";
import { readInvitation } from "@zoonk/core/teams/joining/invitation";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname, redirect } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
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

  const [t, invitation, locale] = await Promise.all([
    getExtracted(),
    readInvitation(token),
    getAppLocale(),
  ]);

  if (invitation.status === "in") {
    return redirect({ href: getCompanyPath(invitation.address), locale });
  }

  if (invitation.status === "ended") {
    return (
      <LinkEnded>
        <p>
          <PendingLink
            className={buttonVariants({ size: "lg", variant: "outline" })}
            href={getLoginPath({ locale, next: MY_COMPANY_PATH })}
          >
            {t("I’ve been in before")}
          </PendingLink>
        </p>
      </LinkEnded>
    );
  }

  return (
    <InvitationScreen
      company={invitation.company}
      loginHref={getLoginPath({ locale, next: `/i/${token}` })}
      name={invitation.name}
      pageHref={getPathname({ href: `/i/${token}`, locale })}
      signedInAs={invitation.signedInAs}
      token={token}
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
