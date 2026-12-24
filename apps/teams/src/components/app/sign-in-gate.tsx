import { StepPage } from "@/components/steps/step-page";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { CurrentPageLoginAnchor } from "@zoonk/learner-web/components/current-page-login-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";

/** The whole page, in place of what only signed-in people see. Whoever signs in comes back to the page it's on. */
export async function SignInGate({ mark, title }: { mark?: React.ReactNode; title?: string }) {
  const t = await getExtracted();

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterLink href="/login" link={CurrentPageLoginAnchor}>
              {t("Continue")}
            </EnterLink>
          </BottomBarActions>
        </BottomBar>
      }
      mark={mark}
      title={title ?? t("Log in to continue")}
    >
      <p className="text-muted-foreground">
        {t("With Google, Apple or a code we send to your email.")}
      </p>
    </StepPage>
  );
}
