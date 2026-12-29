import { AccountActions, AccountContent, AccountFrame } from "@/components/account/account-frame";
import { getTeamInvitation } from "@zoonk/core/brands/team/invitations";
import { type BrandRole } from "@zoonk/core/brands/team/roles";
import { getSession } from "@zoonk/core/users/get-session";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { getLoginPath, loginHref } from "@zoonk/learner-web/lib/auth/login-href";
import { BottomBarSkeleton } from "@zoonk/ui/components/bottom-bar";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { JoinButton } from "./join-button";

type Props = PageProps<"/[lang]/join/[invitationId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Join a team") };
}

async function Invitation({ params }: Props) {
  const { invitationId } = await params;

  const [invitation, session, t, locale] = await Promise.all([
    getTeamInvitation(invitationId),
    getSession(),
    getExtracted(),
    getAppLocale(),
  ]);

  const next = `/join/${invitationId}`;

  if (invitation.status === "unauthorized" || !session) {
    return redirect({ href: loginHref({ locale, next }), locale });
  }

  if (invitation.status !== "ready") {
    return (
      <AccountFrame person={session.user}>
        <AccountContent>
          <h1 className="text-title text-balance">{t("This invitation isn’t for this account")}</h1>
          <p className="wrap-anywhere">
            {t(
              "You’re logged in as {email}. It may be for another email, or it may have expired.",
              { email: session.user.email },
            )}
          </p>
        </AccountContent>
        <AccountActions>
          <EnterLink href={getLoginPath({ locale, next })} link={PendingLink}>
            {t("Use another account")}
          </EnterLink>
        </AccountActions>
      </AccountFrame>
    );
  }

  const { company, inviter, role } = invitation;

  const invitedAs: Record<BrandRole, string> = {
    admin: t("{name} invited you as an admin.", { name: inviter }),
    member: t("{name} invited you as a member.", { name: inviter }),
    owner: t("{name} invited you as an owner.", { name: inviter }),
  };

  return (
    <AccountFrame person={session.user}>
      <AccountContent>
        <CompanyMark className="size-12" {...company} />
        <h1 className="text-title text-balance wrap-anywhere">
          {t("Join {company}?", { company: company.name })}
        </h1>
        <p className="wrap-anywhere">{invitedAs[role]}</p>
      </AccountContent>
      <JoinButton invitationId={invitationId} />
    </AccountFrame>
  );
}

export default function JoinPage(props: Props) {
  return (
    <Suspense
      fallback={
        <AccountFrame person={null}>
          <AccountContent>
            <Skeleton className="size-12 rounded-xl" />
            <Skeleton className="h-9 w-60 max-w-full rounded-lg" />
          </AccountContent>
          <BottomBarSkeleton />
        </AccountFrame>
      }
    >
      <Invitation {...props} />
    </Suspense>
  );
}
