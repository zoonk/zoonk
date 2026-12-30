"use client";

import { type PageMission } from "@zoonk/core/people/mission/contract";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { MissionSheetRow } from "./mission-sheet-row";
import { type PageMissionLinks } from "./page-mission-links";
import { usePageStepNames } from "./page-mission-words";

const pageMissionSheet = createOnDemand(() => import("./page-mission-sheet"));

/** Filling one's own page, for as long as the read offers it. */
export function PageMissionRow({
  links,
  mission,
  person,
}: {
  links: PageMissionLinks;
  mission: PageMission;
  person: { image: string | null; name: string } | null;
}) {
  const t = useExtracted();
  const names = usePageStepNames();
  const next = mission.steps.find(({ isDone }) => !isDone)?.key;

  return (
    <MissionSheetRow
      art={
        person?.image ? (
          <PersonAvatar className="size-full" person={person} />
        ) : (
          <UserRoundIcon aria-hidden="true" className="text-muted-foreground size-7/12" />
        )
      }
      done={mission.steps.filter(({ isDone }) => isDone).length}
      next={next ? names[next] : null}
      sheet={pageMissionSheet}
      title={t("Your page")}
      total={mission.steps.length}
    >
      {({ PageMissionSheet }, sheet) => (
        <PageMissionSheet {...sheet} links={links} mission={mission} />
      )}
    </MissionSheetRow>
  );
}
