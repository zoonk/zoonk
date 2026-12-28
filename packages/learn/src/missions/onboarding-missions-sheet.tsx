"use client";

import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { Drawer, DrawerPopup } from "@zoonk/ui/components/drawer";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type MissionSheetProps } from "./mission-sheet-row";
import { type OnboardingMissionLinks } from "./onboarding-mission-links";
import { OnboardingMissionsList } from "./onboarding-missions-list";

export function OnboardingMissionsSheet({
  buddy,
  links,
  missions,
  ...sheet
}: MissionSheetProps & {
  buddy: LearnBuddy | null;
  links: OnboardingMissionLinks;
  missions: OnboardingMissionsView;
}) {
  return (
    <Drawer {...sheet}>
      <DrawerPopup>
        <OnboardingMissionsList buddy={buddy} links={links} missions={missions} />
      </DrawerPopup>
    </Drawer>
  );
}
