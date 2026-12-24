import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { LearnerSummarySeed } from "@zoonk/learner-web/components/learner/learner-summary-seed";
import { type Metadata } from "next";

export const metadata: Metadata = { robots: { follow: false, index: false } };

export default function LearnLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <>
      <LearnerSummarySeed>
        <LearnerClock>{children}</LearnerClock>
      </LearnerSummarySeed>
    </>
  );
}
