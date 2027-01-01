import { type HomeActions } from "./home-context";

const nothing = () => Promise.resolve(false);

/** Learn's actions where it's only a picture (an example, a specimen): nothing is saved, started or read. */
export const STILL_HOME_ACTIONS: HomeActions = {
  acceptNextLevel: nothing,
  addBack: nothing,
  chooseExamOption: () => Promise.resolve(null),
  collectionHref: "#",
  courseHref: () => "#",
  dismissFocusTest: nothing,
  energyHref: "#",
  examHref: "#",
  fightHref: () => "#",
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
  pageMission: { hrefOf: () => "#", skip: nothing },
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
