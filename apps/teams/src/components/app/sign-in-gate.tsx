import { StepPage } from "@/components/steps/step-page";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { CurrentPageLoginAnchor } from "@zoonk/learner-web/components/current-page-login-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { getExtracted } from "next-intl/server";

export async function SignInGate({
  how,
  mark,
  title,
}: {
  /** In place of the ways to log in, for whoever may think they need something else. */
  how?: string;
  mark?: React.ReactNode;
  title?: string;
}) {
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
        {how ?? t("With Google, Apple or a code we send to your email.")}
      </p>
    </StepPage>
  );
}
