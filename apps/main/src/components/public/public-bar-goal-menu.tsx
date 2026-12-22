"use client";

import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";
import { LearnerProvider } from "@zoonk/learner-web/components/learn/learner-provider";
import { LearnGoalMenu } from "@zoonk/learner-web/frame/learn-goal-menu";

export function PublicBarGoalMenu() {
  return (
    <InheritedLearnMessages>
      <LearnerProvider>
        <LearnGoalMenu />
      </LearnerProvider>
    </InheritedLearnMessages>
  );
}
