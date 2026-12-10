"use client";

import { ListGroup } from "../_components/list-group";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useMissionName, useMissionStateLabel } from "./mission-copy";
import { type GoalMission, type MissionLinks, useMissionOpen } from "./mission-links";
import { MissionListRow } from "./mission-list";
import { MissionMark } from "./mission-mark";

function MissionRow({
  buddy,
  links,
  mission,
}: {
  buddy: LearnBuddy | null;
  links: MissionLinks;
  mission: GoalMission;
}) {
  const missionName = useMissionName(buddy);
  const stateLabel = useMissionStateLabel(buddy);
  const done = mission.status === "done";
  const opens = done ? undefined : mission.opens;
  const target = useMissionOpen({ links, opens });

  return (
    <MissionListRow
      mark={<MissionMark buddy={buddy} done={done} kind={mission.kind} />}
      muted={done}
      name={missionName(mission)}
      stateLabel={stateLabel({ asks: Boolean(links.askBuddy), done, kind: mission.kind, opens })}
      target={target}
    />
  );
}

/** One row per mission, done ones checked, each opening where it's done. */
export function MissionRows({
  buddy,
  links,
  missions,
}: {
  buddy: LearnBuddy | null;
  links: MissionLinks;
  missions: readonly GoalMission[];
}) {
  return (
    <ListGroup>
      <ul>
        {missions.map((mission) => (
          <li key={mission.kind}>
            <MissionRow buddy={buddy} links={links} mission={mission} />
          </li>
        ))}
      </ul>
    </ListGroup>
  );
}
