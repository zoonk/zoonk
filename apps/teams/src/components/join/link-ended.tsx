import { StepPage } from "@/components/steps/step-page";
import { useExtracted } from "next-intl";

/** For a link that ended, was used, was stopped or never was: the same words for all of them. */
export function LinkEnded({ children }: { children?: React.ReactNode }) {
  const t = useExtracted();

  return (
    <StepPage title={t("This link ended")}>
      <p className="text-muted-foreground">{t("Ask whoever sent it for a new one.")}</p>
      {children}
    </StepPage>
  );
}
