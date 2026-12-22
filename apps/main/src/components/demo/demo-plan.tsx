"use client";

import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import {
  NO_TODAY_HOST_NOTICES,
  type TodayActions,
  TodayScreenProvider,
} from "@zoonk/learn/today/today-context";
import { TodayHeading } from "@zoonk/learn/today/today-heading";
import { TodayPathStage } from "@zoonk/learn/today/today-path-stage";
import { TodaySet } from "@zoonk/learn/today/today-set";

const nothing = () => Promise.resolve(false);

/** Today's own actions, none of which does anything on a demo: nothing is saved or started. */
const DEMO_TODAY_ACTIONS: TodayActions = {
  acceptNextLevel: nothing,
  archiveGoal: nothing,
  chooseExamOption: () => Promise.resolve(null),
  collectionHref: "#",
  courseHref: () => "#",
  dismissFocusTest: nothing,
  examHref: "#",
  keepStudying: nothing,
  lessonAgainHref: () => "#",
  lessonsHref: "#",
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
  mistakesHref: "#",
  open: () => ({ href: "#" }),
  prepare: nothing,
  profileQuestionHref: () => "#",
  readLesson: () => Promise.resolve(null),
  readWeeklyRecap: () => Promise.resolve(null),
  refresh: () => null,
  reread: () => null,
  retryRebuild: nothing,
  skip: nothing,
  startFocusTest: nothing,
  undoExamChoice: nothing,
};

/**
 * A plan's next lessons as the learner's Today draws them: its stage, then its block. `pictured` draws
 * it inside another page, which keeps its own heading.
 */
export function DemoPlan({
  pictured = false,
  today,
}: {
  pictured?: boolean;
  today: GoalTodayView;
}) {
  return (
    <TodayScreenProvider
      value={{
        actions: DEMO_TODAY_ACTIONS,
        buddy: null,
        examOver: false,
        notices: NO_TODAY_HOST_NOTICES,
        preparing: false,
        today,
      }}
    >
      <div className="pb-6">
        <TodayHeading pictured={pictured} />
        {today.next.status === "study" && today.next.stage && today.next.stage.lessonsTotal > 0 && (
          <TodayPathStage className="mt-7" next={today.next} stage={today.next.stage} />
        )}
        {today.next.status === "study" && (
          <div className="mt-7">
            <TodaySet next={today.next} />
          </div>
        )}
      </div>
    </TodayScreenProvider>
  );
}
