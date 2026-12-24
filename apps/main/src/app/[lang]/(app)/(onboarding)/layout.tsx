import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { LearnerSummarySeed } from "@zoonk/learner-web/components/learner/learner-summary-seed";

export default function OnboardingLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <>
      <LearnerSummarySeed>
        <LearnerClock>{children}</LearnerClock>
      </LearnerSummarySeed>
    </>
  );
}
