import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { UseAnotherAccount } from "@zoonk/learner-web/company/use-another-account";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";

/** For whoever is logged in with an email this company doesn't open for. */
export function OtherAccount({
  company,
  nextHref,
  signedInAs,
  title,
}: {
  company: React.ComponentProps<typeof CompanyName>;
  /** Where they log in with the right one. */
  nextHref: string;
  signedInAs: string;
  title: string;
}) {
  const t = useExtracted();

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <UseAnotherAccount nextHref={nextHref} variant="default" />
          </BottomBarActions>
        </BottomBar>
      }
      mark={<CompanyName {...company} />}
      title={<span className="wrap-anywhere">{title}</span>}
    >
      <p className="wrap-anywhere">{t("You’re logged in as {email}.", { email: signedInAs })}</p>
    </StepPage>
  );
}
