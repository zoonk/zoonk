import { SETUP_STEPS, type SetupStep } from "@zoonk/core/brands/pages/setup-steps";
import { StepDots } from "@zoonk/learn/_components/step-dots";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { BackLink } from "@zoonk/ui/components/page-top";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";

function toBackLink(back: string | (() => void)) {
  if (typeof back === "function") {
    return <button onClick={back} type="button" />;
  }

  return back.startsWith("https://") ? <DocumentLink href={back} /> : <Link href={back} />;
}

/** One of the steps between a company typing its website and its academy. */
export function SetupScreen({
  back,
  step,
  ...props
}: Omit<React.ComponentProps<typeof StepScreen>, "mark" | "middle"> & {
  /** The step before: its page here, or whatever goes back to it. */
  back?: string | (() => void);
  step: SetupStep;
}) {
  const t = useExtracted();

  return (
    <StepScreen
      mark={
        back && (
          <BackLink aria-label={t("Back")} render={toBackLink(back)}>
            {t("Back")}
          </BackLink>
        )
      }
      middle={
        <StepDots
          className="w-full"
          current={SETUP_STEPS.indexOf(step)}
          total={SETUP_STEPS.length}
        />
      }
      {...props}
    />
  );
}
