"use client";

import { countDoneMissions } from "@zoonk/core/sessions/missions";
import { useExtracted } from "next-intl";
import { SheetRow } from "../_components/sheet-row";
import { BuddyArt } from "../buddies/buddy-art";
import { MissionsRing } from "../buddies/missions-ring";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GoalMission, type MissionLinks } from "./mission-links";
import { MissionRows } from "./mission-rows";

export function useMissionsCount() {
  const t = useExtracted();

  return ({ done, total }: { done: number; total: number }): string =>
    t({
      description: "Beside “Missions”: how many of today's missions are done, such as “1 of 3”.",
      message: "{done, number} of {total, number}",
      values: { done, total },
    });
}

/**
 * The day's missions as a row: the buddy wearing them as a ring, and how many are done. Its sheet
 * lists them. Nothing on a day without missions.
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
  const count = useMissionsCount();
  const done = countDoneMissions(missions);

  if (missions.length === 0) {
    return null;
  }

  return (
    <SheetRow
      icon={
        <MissionsRing
          className="size-4 shrink-0"
          missions={{ done, total: missions.length }}
          moment={false}
        >
          <BuddyArt buddy={buddy} className="size-3" view="face" />
        </MissionsRing>
      }
      title={t("Missions")}
      trailing={count({ done, total: missions.length })}
    >
      <MissionRows buddy={buddy} links={links} missions={missions} />
    </SheetRow>
  );
}
