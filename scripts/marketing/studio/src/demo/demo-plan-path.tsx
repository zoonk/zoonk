"use client";

import {
  StageList,
  StageListEnd,
  StageListPlace,
  getPlaceKey,
} from "@zoonk/learn/stages/stage-list";
import { type StageRow, findHere, listStagePlaces } from "@zoonk/learn/stages/stage-rows";

/** A plan as All stages draws it: its stages down one line to the goal's flag. */
export function DemoPlanPath({ stages }: { stages: readonly StageRow[] }) {
  return (
    <StageList>
      {listStagePlaces({ here: findHere(stages), stages }).map((place, index) => (
        <StageListPlace
          hrefFor={() => null}
          isFirst={index === 0}
          key={getPlaceKey(place)}
          place={place}
          showSubject={false}
        />
      ))}
      <StageListEnd isReached={false}>{null}</StageListEnd>
    </StageList>
  );
}
