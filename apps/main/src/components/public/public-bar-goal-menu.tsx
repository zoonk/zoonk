"use client";

import { LearnGoalMenu } from "@/app/[lang]/(app)/(learn)/_components/learn-goal-menu";
import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";

export function PublicBarGoalMenu() {
  return (
    <InheritedLearnMessages>
      <MainLearnProvider>
        <LearnGoalMenu />
      </MainLearnProvider>
    </InheritedLearnMessages>
  );
}
