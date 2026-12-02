"use client";

import { isFullMeal } from "@zoonk/core/sessions/missions";
import { useExtracted, useFormatter } from "next-intl";
import { ListGroup } from "../_components/list-group";
import { useTodayScreen } from "../today/today-context";
import { MissionsFace } from "../today/today-missions-face";
import { MissionRow } from "./missions-card";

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
