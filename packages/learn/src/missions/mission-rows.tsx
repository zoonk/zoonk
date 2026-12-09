"use client";

import { ListGroup } from "../_components/list-group";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { MissionStepLine, useMissionName, useMissionStateLabel } from "./mission-copy";
import { type MissionLinks, type MissionView, useMissionOpen } from "./mission-links";
import { MissionListRow } from "./mission-list";
import { MissionMark } from "./mission-mark";

function getWaitReason(mission: MissionView) {
  return "waitReason" in mission ? mission.waitReason : undefined;
}

function MissionRow({
  buddy,
  links,
  mission,
  weeklyCall,
}: {
  buddy: LearnBuddy | null;
  links: MissionLinks;
  mission: MissionView;
  weeklyCall?: boolean;
}) {
  const missionName = useMissionName(buddy, { weeklyCall });
  const stateLabel = useMissionStateLabel(buddy);
  const done = mission.status === "done";
  const waitReason = getWaitReason(mission);
  const opens = done || waitReason ? undefined : mission.opens;
  const target = useMissionOpen({ links, opens });

  return (
    <MissionListRow
      detail={done ? null : <MissionStepLine waits={Boolean(waitReason)} />}
      mark={<MissionMark buddy={buddy} done={done} kind={mission.kind} />}
      muted={done || Boolean(waitReason)}
      name={missionName(mission)}
      stateLabel={stateLabel({
        asks: Boolean(links.askBuddy),
        done,
        kind: mission.kind,
        opens,
        waitReason,
      })}
      target={target}
    />
  );
}

/** One row per mission, done ones checked, each opening where it's done. */
export function MissionRows({
  buddy,
  links,
  missions,
  weeklyCall,
}: {
  buddy: LearnBuddy | null;
  links: MissionLinks;
  missions: readonly MissionView[];
  /** The week's item is a call rather than a fight with the Trickster. */
  weeklyCall?: boolean;
}) {
  return (
    <ListGroup>
      <ul>
        {missions.map((mission) => (
          <li key={mission.kind}>
            <MissionRow buddy={buddy} links={links} mission={mission} weeklyCall={weeklyCall} />
          </li>
        ))}
      </ul>
    </ListGroup>
  );
}
