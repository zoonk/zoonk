"use client";

import { countDoneMissions } from "@zoonk/core/sessions/missions";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "../_components/page";
import { useCountOf } from "../_utils/count-of";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { type GoalMission, type MissionLinks } from "./mission-links";
import { MissionRows } from "./mission-rows";

/** The day's missions in full, where there's room for them. Nothing on a day without missions. */
export function MissionsSection({
  buddy,
  links,
  missions,
}: {
  buddy: LearnBuddy | null;
  links: MissionLinks;
  missions: readonly GoalMission[];
}) {
  const t = useExtracted();
  const titleId = useId();
  const countOf = useCountOf();

  if (missions.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby={titleId} className="gap-1" data-slot="missions-section">
      <PageSectionHeader>
        <span className="flex items-center gap-2">
          <BuddyArt buddy={buddy} className="size-5" view="face" />
          <PageSectionTitle id={titleId}>{t("Missions")}</PageSectionTitle>
        </span>
        <PageSectionDetail>
          {countOf(countDoneMissions(missions), missions.length)}
        </PageSectionDetail>
      </PageSectionHeader>
      <MissionRows buddy={buddy} links={links} missions={missions} />
    </PageSection>
  );
}
