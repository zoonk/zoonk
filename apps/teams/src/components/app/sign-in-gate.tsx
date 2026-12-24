import { StepPage } from "@/components/steps/step-page";
import { CurrentPageLoginLink } from "@zoonk/learner-web/components/current-page-login-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";

/** The whole page, in place of what only signed-in people see. Whoever signs in comes back to the page it's on. */
export async function SignInGate({ mark, title }: { mark?: React.ReactNode; title?: string }) {
  const t = await getExtracted();

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <CurrentPageLoginLink
              className={buttonVariants({ className: "w-full lg:w-auto", size: "xl" })}
            >
              {t("Continue")}
            </CurrentPageLoginLink>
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
