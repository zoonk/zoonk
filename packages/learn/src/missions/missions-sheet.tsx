"use client";

import { isFullMeal } from "@zoonk/core/sessions/missions";
import { useExtracted, useFormatter } from "next-intl";
import { ListGroup } from "../_components/list-group";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { useTodayScreen } from "../today/today-context";
import { MissionsFace } from "../today/today-missions-face";
import { MissionStepLine, useMissionName, useMissionStateLabel } from "./mission-copy";
import { type MissionLinks, type MissionView, useMissionOpen } from "./mission-links";
import { MissionListRow } from "./mission-list";
import { MissionMark } from "./mission-mark";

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
  const opens = done || mission.waitReason ? undefined : mission.opens;
  const target = useMissionOpen({ links, opens });

  return (
    <MissionListRow
      detail={done ? null : <MissionStepLine mission={mission} />}
      mark={<MissionMark buddy={buddy} done={done} kind={mission.kind} />}
      muted={done || Boolean(mission.waitReason)}
      name={missionName(mission)}
      stateLabel={stateLabel({
        asks: Boolean(links.askBuddy),
        done,
        kind: mission.kind,
        opens,
        waitReason: mission.waitReason,
      })}
      target={target}
    />
  );
}

/**
 * The day's missions behind Today's row: the buddy wearing them as a ring beside what doing them all
 * earns, then one row per mission, done ones checked.
 */
export function MissionsSheet() {
  const t = useExtracted();
  const format = useFormatter();
  const { actions, buddy, missions, today } = useTodayScreen();

  if (!missions) {
    return null;
  }

  const won = isFullMeal(missions.missions) && missions.fullMeal.earned;

  return (
    <div className="flex flex-col gap-4" data-slot="missions-sheet">
      <div className="flex items-center gap-4">
        <MissionsFace className="size-14" faceClassName="size-11" />
        <p className="flex flex-col">
          <span
            className="text-readout text-brain-text text-4xl tabular-nums"
            data-earned={won || undefined}
          >
            {`+${format.number(missions.fullMeal.bonus)}`}
          </span>
          <span className="text-muted-foreground text-compact font-medium">{t("Brain Power")}</span>
        </p>
      </div>

      <ListGroup>
        <ul>
          {missions.missions.map((mission) => (
            <li key={mission.kind}>
              <MissionRow
                buddy={buddy}
                links={actions.missionLinks}
                mission={mission}
                weeklyCall={today.weeklyActivities?.some(
                  (weekly) => weekly.activity === "conversation",
                )}
              />
            </li>
          ))}
        </ul>
      </ListGroup>
    </div>
  );
}
