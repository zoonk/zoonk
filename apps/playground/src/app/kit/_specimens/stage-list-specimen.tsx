"use client";

import FIXTURES from "@zoonk/core/fixtures/goal-stages.json";
import { goalStagesSchema } from "@zoonk/core/plans/stage-contract";
import { ListRowContent, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import {
  StageList,
  StageListEnd,
  StageListPlace,
  getPlaceKey,
} from "@zoonk/learn/stages/stage-list";
import { findHere, listStagePlaces } from "@zoonk/learn/stages/stage-rows";
import { ADAPTERS } from "../../design/moments/celebration-specimens";

const GOALS = {
  course: { goal: "Photography", view: FIXTURES.course },
  exam: { goal: "ENEM 2027", view: FIXTURES.exam },
  language: { goal: "Italian for a year in Rome", view: FIXTURES.language },
  topics: { goal: "Photography", view: FIXTURES["topics-ahead"] },
} as const;

function isGoal(state: string): state is keyof typeof GOALS {
  return state in GOALS;
}

export function StageListSpecimen({ state }: { state: string }) {
  const { goal, view } = GOALS[isGoal(state) ? state : "course"];
  const { stages } = goalStagesSchema.parse(view);
  const here = findHere(stages);

  return (
    <LearnProvider adapters={ADAPTERS}>
      <StageList className="max-w-column px-(--page-gutter,1rem) py-4">
        {listStagePlaces({ here, stages }).map((place, index) => (
          <StageListPlace
            hrefFor={() => "#"}
            isFirst={index === 0}
            key={getPlaceKey(place)}
            place={place}
            showSubject
          />
        ))}
        <StageListEnd isReached={false}>
          <ListRowContent>
            <ListRowTitle>{goal}</ListRowTitle>
          </ListRowContent>
        </StageListEnd>
      </StageList>
    </LearnProvider>
  );
}
