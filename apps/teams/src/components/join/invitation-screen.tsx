"use client";

import { GivenIcon } from "@/components/given/given-icon";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { acceptInvitationAction } from "@/lib/actions/start-actions";
import { FIRST_PATH, WAITING_PATH, getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import { type Invitation } from "@zoonk/core/teams/joining/invitation";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { UseAnotherAccount } from "@zoonk/learner-web/company/use-another-account";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

type Ready = Extract<Invitation, { status: "ready" }>;

/** What waits for them, and one press to be inside, signed in, with nothing to make up. */
export function InvitationScreen({
  company,
  loginHref,
  name,
  pageHref,
  signedInAs,
  token,
  waits,
  who,
}: Pick<Ready, "waits" | "who"> & {
  company: { color: string | null; logo: string | null; name: string };
  /** For an email that has an account already, which comes back here signed in. */
  loginHref: string;
  name: string;
  /** This page, for whoever signs out to use the invitation's own email. */
  pageHref: string;
  /** The account a press would use, when it isn't the one it was sent to. */
  signedInAs: string | null;
  token: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const locale = useAppLocale();
  const failed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  const open = () =>
    startTransition(async () => {
      const { data: used } = await safeAsync(() => acceptInvitationAction(token, locale));

      if (used?.status === "in") {
        router.replace(getCompanyPath(used.address, FIRST_PATH));
      } else if (used?.status === "waits") {
        router.replace(WAITING_PATH);
      } else if (used?.status === "signIn") {
        globalThis.location.assign(loginHref);
      } else if (used?.status === "ended") {
        showErrorToast(t("This link ended. Ask for a new one."));
      } else {
        failed();
      }
    });

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={pending} onClick={open}>
              {t({
                description:
                  "[start-button] A button. On an invitation: opens the company's page and signs them in.",
                message: "Start",
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      mark={<CompanyName {...company} />}
      title={t({
        description: "{name} is the first name of somebody new at a company.",
        message: "Welcome, {name}",
        values: { name: getFirstName(name) },
      })}
    >
      {waits.length > 0 && (
        <ListGroup as="ul">
          {waits.map(({ id, isRequired, kind, minutes, title }) => (
            <li key={id}>
              <ListRow>
                <ListRowIcon>
                  <GivenIcon isRequired={isRequired} kind={kind} />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{title}</ListRowTitle>
                </ListRowContent>
                {minutes !== null && (
                  <ListRowTrailing>
                    {t("{minutes} min", { minutes: String(minutes) })}
                  </ListRowTrailing>
                )}
              </ListRow>
            </li>
          ))}
        </ListGroup>
      )}
      {who?.by && (
        <div className="flex items-center gap-3">
          <PersonAvatar person={{ name: who.by }} size="default" />
          <p>
            {who.team
              ? t({
                  description:
                    "On an invitation to a company's training. {name} is a colleague and {team} a team there, such as Support.",
                  message: "{name} invited you to {team}",
                  values: { name: who.by, team: who.team },
                })
              : t({
                  description: "On an invitation to a company's training. {name} is a colleague.",
                  message: "{name} invited you",
                  values: { name: who.by },
                })}
          </p>
        </div>
      )}
      {signedInAs && (
        <div className="flex flex-col items-start gap-4">
          <p className="wrap-anywhere">
            {t("You’re logged in as {email}.", { email: signedInAs })}
          </p>
          <UseAnotherAccount nextHref={pageHref} />
        </div>
      )}
    </StepPage>
  );
}
