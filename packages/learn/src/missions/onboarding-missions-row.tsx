"use client";

import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { CalendarCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRow, ListRowContent, ListRowIcon, ListRowTitle } from "../_components/list-group";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { MissionSheetRow } from "./mission-sheet-row";
import { type OnboardingMissionLinks, getCurrentMission } from "./onboarding-mission-links";
import { useMissionName } from "./onboarding-mission-name";
import { useStepName } from "./onboarding-mission-words";

const missionsSheet = createOnDemand(() => import("./onboarding-missions-sheet"));

export function OnboardingMissionsRow({
  buddy,
  links,
  missions,
}: {
  buddy: LearnBuddy | null;
  links: OnboardingMissionLinks;
  missions: OnboardingMissionsView;
}) {
  const missionName = useMissionName();
  const stepName = useStepName(buddy);
  const current = getCurrentMission(missions);

  if (!current) {
    return null;
  }

  return (
    <MissionSheetRow
      art={<BuddyArt buddy={buddy} className="size-full" view="face" />}
      done={current.done}
      next={missions.next && stepName(missions.next.step)}
      sheet={missionsSheet}
      title={missionName(current.key)}
      total={current.total}
    >
      {({ OnboardingMissionsSheet }, sheet) => (
        <OnboardingMissionsSheet {...sheet} buddy={buddy} links={links} missions={missions} />
      )}
    </MissionSheetRow>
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
