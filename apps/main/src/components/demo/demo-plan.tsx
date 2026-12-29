"use client";

import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { HomeContext } from "@zoonk/learn/home/home-context";
import { HomeMain } from "@zoonk/learn/home/home-screen";
import { STILL_HOME_ACTIONS } from "@zoonk/learn/home/still-home-actions";

/** A plan's next lessons as Learn draws them: the road, then the stage with its next lesson first. */
export function DemoPlan({ learn }: { learn: GoalLearnView }) {
  return (
    <HomeContext
      value={{
        actions: STILL_HOME_ACTIONS,
        buddy: null,
        hostRows: { pronunciation: null, uploadRequest: null },
        learn,
        person: null,
        rereading: false,
      }}
    >
      <div className="pb-6">
        <HomeMain picked={null} />
      </div>
    </HomeContext>
  );
}
