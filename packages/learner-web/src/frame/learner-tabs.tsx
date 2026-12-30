"use client";

import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import {
  LearnBottomNavigation,
  LearnSideNavigation,
  type LearnTabMissions,
} from "@zoonk/learn/shell/learn-navigation";
import { Suspense } from "react";
import { useLearnerSite } from "../components/learn/learner-site";
import { usePathname } from "../i18n/navigation";
import { getPhoneTab } from "../lib/learn/active-tab";
import { useTabMissions } from "../lib/learn/tab-missions-provider";
import { type LearnerSummaryState } from "../lib/learner/learner-snapshot";
import { useActiveTab, useIsOnboarding } from "./frame-path";

type TabsProps = { buddy?: LearnBuddy | null; missions?: LearnTabMissions };

function getSummaryTabs(learner: LearnerSummaryState) {
  if (learner.status === "ready") {
    const { buddy, missions, readAt } = learner.summary;
    return { buddy, missions, readAt };
  }

  if (learner.status === "visitor") {
    return { buddy: null, missions: null };
  }

  return {};
}

function useFrameTabs(learner: LearnerSummaryState): TabsProps {
  const { buddy, ...read } = getSummaryTabs(learner);
  return { buddy, missions: useTabMissions(read) };
}

function CurrentSideTabs(tabs: TabsProps & { listsPractice: boolean }) {
  return <LearnSideNavigation {...tabs} activeTab={useActiveTab()} />;
}

/** Onboarding has no tab bar: until the plan exists the tabs would only lead to a half-made one. */
function CurrentBottomTabs({ buddy, missions }: TabsProps) {
  const activeTab = getPhoneTab(usePathname());
  const { openSearch } = useLearnerSite();

  if (useIsOnboarding()) {
    return null;
  }

  return (
    <LearnBottomNavigation
      activeTab={activeTab}
      buddy={buddy}
      missions={missions}
      onSearch={openSearch}
    />
  );
}

/** `contents` keeps the bar sticky to the frame. */
const ONBOARDING_FIRST_PAINT_CLASS =
  "contents [[data-slot=learn-shell-content]:has([data-onboarding-bar])_&]:hidden";

/** A page with its own id has a path only known once it's open, so the tabs are unmarked until then. */
export function LearnerSideTabs({ learner }: { learner: LearnerSummaryState }) {
  const { company } = useLearnerSite();
  // A company's sidebar lists its own pages there instead.
  const tabs = { ...useFrameTabs(learner), listsPractice: !company };

  return (
    <Suspense fallback={<LearnSideNavigation {...tabs} activeTab={null} />}>
      <CurrentSideTabs {...tabs} />
    </Suspense>
  );
}

export function LearnerBottomTabs({ learner }: { learner: LearnerSummaryState }) {
  const { buddy, missions } = useFrameTabs(learner);
  const { openSearch } = useLearnerSite();

  return (
    <Suspense
      fallback={
        <div className={ONBOARDING_FIRST_PAINT_CLASS}>
          <LearnBottomNavigation
            activeTab={null}
            buddy={buddy}
            missions={missions}
            onSearch={openSearch}
          />
        </div>
      }
    >
      <CurrentBottomTabs buddy={buddy} missions={missions} />
    </Suspense>
  );
}
