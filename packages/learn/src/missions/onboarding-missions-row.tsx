"use client";

import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { Drawer, DrawerPopup, DrawerTrigger } from "@zoonk/ui/components/drawer";
import { CalendarCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRow,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useCountOf } from "../_utils/count-of";
import { BuddyArt } from "../buddies/buddy-art";
import { MissionsRing } from "../buddies/missions-ring";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type OnboardingMissionLinks, getCurrentMission } from "./onboarding-mission-links";
import { useStepName } from "./onboarding-mission-words";
import { OnboardingMissionsSheet } from "./onboarding-missions-sheet";

/**
 * Today's Missions row while the onboarding missions last: the buddy in the current mission's ring,
 * the next step, and how much of the mission is done. It opens the sheet.
 */
export function OnboardingMissionsRow({
  buddy,
  links,
  missions,
}: {
  buddy: LearnBuddy | null;
  links: OnboardingMissionLinks;
  missions: OnboardingMissionsView;
}) {
  const t = useExtracted();
  const countOf = useCountOf();
  const stepName = useStepName(buddy);
  const current = getCurrentMission(missions);

  if (!current) {
    return null;
  }

  return (
    <Drawer>
      <DrawerTrigger render={<ListRowButton />}>
        <ListRowLeading>
          <MissionsRing
            className="size-9 shrink-0"
            missions={{ done: current.done, total: current.total }}
            moment={false}
          >
            <BuddyArt buddy={buddy} className="size-6" view="face" />
          </MissionsRing>
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="text-base">{t("Missions")}</ListRowTitle>
            {missions.next && (
              <ListRowDescription className="text-sm">
                {t("Next: {step}", { step: stepName(missions.next.step) })}
              </ListRowDescription>
            )}
          </ListRowContent>
          <ListRowTrailing className="font-mono tabular-nums">
            {countOf(current.done, current.total)}
          </ListRowTrailing>
        </ListRowBody>
      </DrawerTrigger>

      <DrawerPopup>
        <OnboardingMissionsSheet buddy={buddy} links={links} missions={missions} />
      </DrawerPopup>
    </Drawer>
  );
}

/** The day the onboarding missions end: the row says when the daily ones begin. */
export function DailyMissionsTomorrow() {
  const t = useExtracted();

  return (
    <ListRow className="gap-3" data-slot="daily-missions-tomorrow">
      <ListRowIcon>
        <CalendarCheckIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="text-muted-foreground font-normal">
          {t("Daily missions start tomorrow.")}
        </ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}
