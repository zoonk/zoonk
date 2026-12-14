"use client";

import { countDoneMissions } from "@zoonk/core/sessions/missions";
import { ListChecksIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SheetRow } from "../_components/sheet-row";
import { BuddyArt } from "../buddies/buddy-art";
import { MissionsRing } from "../buddies/missions-ring";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GoalMission, type MissionLinks } from "./mission-links";
import { MissionRows } from "./mission-rows";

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
  const done = countDoneMissions(missions);

  if (missions.length === 0) {
    return null;
  }

  return (
    <SheetRow
      icon={
        <MissionsRing
          className="-mx-0.5 size-5 shrink-0"
          missions={{ done, total: missions.length }}
          moment={false}
        >
          <BuddyArt buddy={buddy} className="size-4" view="face" />
        </MissionsRing>
      }
      title={t("Missions")}
      trailing={
        <span className="flex items-center gap-1.5">
          <ListChecksIcon aria-hidden="true" className="text-brain size-3.5 shrink-0" />
          {t({
            description:
              "Beside “Missions”: how many of today's missions are done, such as “1 of 3”.",
            message: "{done, number} of {total, number}",
            values: { done, total: missions.length },
          })}
        </span>
      }
    >
      <MissionRows buddy={buddy} links={links} missions={missions} />
    </SheetRow>
  );
}
