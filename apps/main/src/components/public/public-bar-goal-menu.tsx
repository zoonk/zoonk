"use client";

import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";
import { LearnGoalMenu } from "@zoonk/learner-web/frame/learn-goal-menu";

export function PublicBarGoalMenu() {
  return (
    <InheritedLearnMessages>
      <MainLearnProvider>
        <LearnGoalMenu />
      </MainLearnProvider>
    </InheritedLearnMessages>
  );
}
