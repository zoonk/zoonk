import { StepDots } from "@zoonk/learn/_components/step-dots";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { BackLink } from "@zoonk/ui/components/page-top";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";

/** Who the company is, whose it is, what else we read and the academy being written. */
const STEPS = ["company", "owner", "sources", "academy"] as const;

export type SetupStep = (typeof STEPS)[number];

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
      middle={<StepDots className="w-full" current={STEPS.indexOf(step)} total={STEPS.length} />}
      {...props}
    />
  );
}
