"use client";

import { type Road as RoadView } from "@zoonk/core/plans/stage-contract";
import { useEffect, useEffectEvent } from "react";
import { getPlaceHref } from "../_components/place-href";
import { Road } from "../_components/road";
import { toRoadStages } from "../_components/road-view";
import { type HomePickedStage, useHome } from "./home-context";
import { HOME_ROAD_CLASS } from "./home-layout";

/** The exam's eve and its day are the cover's, which says the day. */
const LAST_COUNTED_DAY = 2;

/** Every mark a finger can reach now, since no pointer comes near one before it's tapped. */
function useReadShownStages(road: React.RefObject<HTMLOListElement | null>, current?: number) {
  const { readStageAhead } = useHome().actions;
  const read = useEffectEvent(readStageAhead);

  useEffect(() => {
    if (!road.current || matchMedia("(hover: hover)").matches) {
      return;
    }

    const shown = [...road.current.querySelectorAll<HTMLElement>("[data-stage]")]
      .filter((mark) => mark.checkVisibility())
      .map((mark) => Number(mark.dataset.stage));

    for (const id of new Set(shown)) {
      if (id !== current) {
        read(id);
      }
    }
  }, [current, road]);
}

export function HomeRoad({
  marks,
  picked,
  road,
}: {
  marks: React.RefObject<HTMLOListElement | null>;
  picked: HomePickedStage | null;
  road: RoadView;
}) {
  const { actions, buddy, learn } = useHome();
  const current = road.current?.id;
  const daysLeft = learn.countdown?.daysLeft ?? 0;
  const toStage = ({ id }: { id: number | string }) => (id === current ? null : Number(id));

  useReadShownStages(marks, current);

  return (
    <Road
      buddy={buddy}
      className={HOME_ROAD_CLASS}
      daysLeft={daysLeft >= LAST_COUNTED_DAY ? daysLeft : undefined}
      hrefFor={({ closer, stage }) =>
        getPlaceHref({
          closer,
          isNext: closer?.state === "now",
          links: {
            fight: actions.fightHref,
            learn: null,
            stage: (id) => actions.stageHref(toStage({ id })),
          },
          stageId: Number(stage.id),
        })
      }
      onNear={(stage) => {
        const id = toStage(stage);

        if (id !== null) {
          actions.readStageAhead(id);
        }
      }}
      onOpen={(stage) => actions.openStage(toStage(stage))}
      progress={learn.progress}
      ref={marks}
      seen={picked?.id}
      stages={toRoadStages(road)}
      total={road.total}
    />
  );
}
