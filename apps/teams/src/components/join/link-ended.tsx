import { StepPage } from "@/components/steps/step-page";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";

/** For a link that ended, was used, was stopped or never was: the same words for all of them. */
export function LinkEnded({
  loginHref,
}: {
  /** The way in for whoever used it already. Left out where nobody has an account, such as an inspector. */
  loginHref?: string;
}) {
  const t = useExtracted();

  return (
    <StepPage
      bar={
        loginHref && (
          <BottomBar>
            <BottomBarActions>
              <EnterLink href={loginHref}>{t("Log in")}</EnterLink>
            </BottomBarActions>
          </BottomBar>
        )
      }
      title={t("This link ended")}
    >
      <p className="text-muted-foreground">{t("Ask whoever sent it for a new one.")}</p>
    </StepPage>
  );
}
