"use client";

import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { type HomeActions, HomeContext } from "@zoonk/learn/home/home-context";
import { HomeMain } from "@zoonk/learn/home/home-screen";

const nothing = () => Promise.resolve(false);

/** Learn's own actions, none of which does anything on a demo: nothing is saved or started. */
const DEMO_ACTIONS: HomeActions = {
  acceptNextLevel: nothing,
  chooseExamOption: () => Promise.resolve(null),
  collectionHref: "#",
  courseHref: () => "#",
  dismissFocusTest: nothing,
  examHref: "#",
  keepStudying: nothing,
  lessonAgainHref: () => "#",
  missionLinks: {
    hrefs: {
      areaPractice: () => "#",
      buddy: "#",
      call: () => "#",
      mistakePractice: "#",
      mockChooser: "#",
      pronunciation: "#",
    },
    openStop: nothing,
  },
  newGoalHref: "#",
  open: () => ({ href: "#" }),
  openStage: () => null,
  prepare: nothing,
  readLesson: () => Promise.resolve(null),
  readStageAhead: () => null,
  readWeeklyRecap: () => Promise.resolve(null),
  refresh: () => null,
  reread: () => null,
  retryRebuild: nothing,
  skip: nothing,
  stageHref: () => "#",
  startFocusTest: nothing,
  startStop: nothing,
  undoExamChoice: nothing,
};

/** A plan's next lessons as Learn draws them: the road, then the stage with its next lesson first. */
export function DemoPlan({ learn }: { learn: GoalLearnView }) {
  return (
    <HomeContext
      value={{
        actions: DEMO_ACTIONS,
        buddy: null,
        hostRows: { pronunciation: null, uploadRequest: null },
        learn,
        rereading: false,
      }}
    >
      <div className="pb-6">
        <HomeMain picked={null} />
      </div>
    </HomeContext>
  );
}
