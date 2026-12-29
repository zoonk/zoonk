"use client";

import { type PageMission } from "@zoonk/core/people/mission/contract";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageMissionRow } from "@zoonk/learn/missions/page-mission-row";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { usePageMissionLinks } from "./use-page-mission-links";

/** On a Learn without a study goal, which has no missions for the row to follow. */
export function FirstGoalPageMission({ mission }: { mission: PageMission }) {
  const learner = useFrameLearner();
  const links = usePageMissionLinks();

  return (
    <ListGroup>
      <PageMissionRow
        links={links}
        mission={mission}
        person={learner.status === "ready" ? learner.summary.account : null}
      />
    </ListGroup>
  );
}
