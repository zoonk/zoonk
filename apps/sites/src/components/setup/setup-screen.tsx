import { SETUP_STEPS, type SetupStep } from "@zoonk/core/brands/pages/setup-steps";
import { StepDots } from "@zoonk/learn/_components/step-dots";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { type BackTo, SetupBack } from "./setup-back";

/** One of the steps between a company typing its website and its academy. */
export function SetupScreen({
  back,
  step,
  ...props
}: Omit<React.ComponentProps<typeof StepScreen>, "mark" | "middle"> & {
  /** The step before: its page here, or whatever goes back to it. */
  back?: BackTo;
  step: SetupStep;
}) {
  return (
    <StepScreen
      mark={back && <SetupBack to={back} />}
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
