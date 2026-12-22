import { LearnerSummarySeed } from "@/components/learner/learner-summary-seed";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";

export default function OnboardingLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <>
      <LearnerClock>{children}</LearnerClock>
      <LearnerSummarySeed />
    </>
  );
}
