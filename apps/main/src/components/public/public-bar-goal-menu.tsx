"use client";

import { LearnGoalMenu } from "@/app/[lang]/(instant)/(app)/(learn)/_components/learn-goal-menu";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";

export function PublicBarGoalMenu() {
  return (
    <InheritedLearnMessages>
      <MainLearnProvider>
        <LearnGoalMenu />
      </MainLearnProvider>
    </InheritedLearnMessages>
  );
}
