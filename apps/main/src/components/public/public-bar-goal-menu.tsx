"use client";

import { LearnGoalMenu } from "@/app/[lang]/(app)/(learn)/_components/learn-goal-menu";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";

export function PublicBarGoalMenu() {
  return (
    <MainLearnProvider>
      <LearnGoalMenu />
    </MainLearnProvider>
  );
}
