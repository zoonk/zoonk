"use client";

import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { acceptInvitationAction } from "@/lib/actions/start-actions";
import { FIRST_PATH, WAITING_PATH, getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { UseAnotherAccount } from "@zoonk/learner-web/company/use-another-account";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** One press and they're inside, signed in, with nothing to make up. */
export function InvitationScreen({
  company,
  loginHref,
  name,
  pageHref,
  signedInAs,
  token,
}: {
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
  const failed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();

  const open = () =>
    startTransition(async () => {
      const { data: used } = await safeAsync(() => acceptInvitationAction(token));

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
                description: "Opens the company's page and signs them in.",
                message: "Open it",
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
      {signedInAs && (
        <div className="flex flex-col items-start gap-4">
          <p className="wrap-anywhere">
            {t("You’re signed in as {email}.", { email: signedInAs })}
          </p>
          <UseAnotherAccount nextHref={pageHref} />
        </div>
      )}
    </StepPage>
  );
}
