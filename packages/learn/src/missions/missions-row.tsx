"use client";

import { countDoneMissions } from "@zoonk/core/sessions/missions";
import { useExtracted } from "next-intl";
import { SheetRow } from "../_components/sheet-row";
import { useCountOf } from "../_utils/count-of";
import { BuddyArt } from "../buddies/buddy-art";
import { MissionsRing } from "../buddies/missions-ring";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useMissionName } from "./mission-copy";
import { type GoalMission, type MissionLinks } from "./mission-links";
import { MissionRows } from "./mission-rows";

/**
 * The day's missions as a row: the buddy wearing them as a ring, the next one and how many are done.
 * Its sheet lists them. Nothing on a day without missions.
 */
export function MissionsRow({
  buddy,
  links,
  missions,
}: {
  buddy: LearnBuddy | null;
  links: MissionLinks;
  missions: readonly GoalMission[];
}) {
  const t = useExtracted();
  const countOf = useCountOf();
  const missionName = useMissionName(buddy);
  const done = countDoneMissions(missions);
  const next = missions.find((mission) => mission.status === "todo");

  if (missions.length === 0) {
    return null;
  }

  return (
    <SheetRow
      description={next && missionName(next)}
      icon={
        <MissionsRing
          className="size-6 shrink-0"
          missions={{ done, total: missions.length }}
          moment={false}
        >
          <BuddyArt buddy={buddy} className="size-4.5" view="face" />
        </MissionsRing>
      }
      title={t("Missions")}
      trailing={countOf(done, missions.length)}
    >
      <MissionRows buddy={buddy} links={links} missions={missions} />
    </SheetRow>
  );
}
