import { randomUUID } from "node:crypto";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { type CapabilityCase, type OwnCase } from "./capability-case";
import { SAID_ID } from "./practice-world";

const WRITE = ["maya", "victor", "writer"] as const;

const WORK = [
  "carla",
  "elena",
  "leo",
  "marcus",
  "maya",
  "nina",
  "noah",
  "priya",
  "victor",
  "writer",
] as const;

const LEAD = ["elena", "leo", "maya", "victor"] as const;

export const PRACTICE_TEAMS_CASES: Partial<Record<string, CapabilityCase>> = {
  addReadySituation: { can: WRITE, input: () => ({ readyId: "no-to-a-raise" }) },
  answerShownPractice: {
    can: ["leo"],
    elsewhere: ({ shownBy }) => ({ answer: "Ask first.", line: 0, shownId: shownBy("carla") }),
    input: ({ shownBy }) => ({ answer: "Say it's free first.", line: 0, shownId: shownBy("nina") }),
  },
  // Ours as we wrote it needs no test, which whoever may ask hears.
  askSituationTest: {
    can: WRITE,
    input: ({ practice }) => ({ situationId: practice.situationId }),
  },
  claimSituation: { can: WRITE, input: () => ({ requestId: randomUUID() }) },
  keepSituation: {
    can: WRITE,
    input: () => ({ holdId: randomUUID(), language: "en", page: null }),
  },
  listShownToMe: { can: WORK, elsewhere: () => ({}), input: () => ({}) },
  listSituations: { can: WRITE, input: () => ({}) },
  openSituation: {
    can: WRITE,
    input: ({ practice }) => ({ isOpen: true, situationId: practice.situationId }),
  },
  saveSituationPage: {
    can: WRITE,
    input: ({ practice }) => ({
      channels: ["phone", "chat"],
      page: sofaArrivedTorn.page,
      situationId: practice.situationId,
    }),
  },
  seeShownPractice: {
    can: ["leo"],
    elsewhere: ({ shownBy }) => ({ shownId: shownBy("carla") }),
    input: ({ shownBy }) => ({ shownId: shownBy("nina") }),
  },
  seeSituationPage: {
    can: WRITE,
    input: ({ practice }) => ({ situationId: practice.situationId }),
  },
  seeTeamPractice: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
};

/** Any of these about a run: a colleague's isn't there. */
function aboutRun(more: () => Record<string, unknown> = () => ({})): OwnCase {
  return {
    input: ({ practice }, persona) => ({ runId: practice.runOf(persona), ...more() }),
    isAboutTheirs: true,
  };
}

/** The same about a practice by phone. */
function aboutCall(more: Record<string, unknown> = {}): OwnCase {
  return {
    input: ({ practice }, persona) => ({ runId: practice.phoneRunOf(persona), ...more }),
    isAboutTheirs: true,
  };
}

export const PRACTICE_OWN_CASES: Partial<Record<string, OwnCase>> = {
  claimCallDoor: aboutCall({ requestId: SAID_ID, started: "Well, it's..." }),
  claimOwnSituation: { input: () => ({ runId: randomUUID() }), isAboutTheirs: false },
  claimPracticeAnswer: aboutRun(() => ({ requestId: SAID_ID })),
  claimPracticeLine: aboutRun(() => ({ requestId: randomUUID(), text: "When do you need it?" })),
  claimPracticeReview: aboutRun(),
  deletePractice: {
    input: ({ practice }, persona) => ({ runId: practice.deletedRunOf(persona) }),
    isAboutTheirs: true,
  },
  dropPracticeLine: aboutRun(() => ({ position: 1 })),
  endPractice: aboutRun(),
  fillOwnSituation: {
    input: ({ practice }, persona) => ({
      language: "en",
      page: sofaArrivedTorn.page,
      runId: practice.unwrittenRunOf(persona),
    }),
    isAboutTheirs: true,
  },
  goBackInPractice: aboutRun(() => ({ position: 1 })),
  // Whoever comes second hears it's taken, which only somebody who got in does.
  joinColleague: { input: ({ practice }) => ({ code: practice.code }), isAboutTheirs: false },
  keepDoorWords: aboutCall({ requestId: SAID_ID, words: "Well, it's... Saturday." }),
  listMyPractices: { input: () => ({}), isAboutTheirs: false },
  listMyShown: { input: () => ({}), isAboutTheirs: false },
  openColleagueCode: { input: ({ practice }) => ({ code: practice.code }), isAboutTheirs: false },
  openTry: {
    input: ({ practice }) => ({
      channel: "chat",
      isHard: false,
      language: "en",
      page: sofaArrivedTorn.page,
      situationId: practice.situationId,
    }),
    isAboutTheirs: false,
  },
  readCallPerson: aboutCall(),
  readPracticeForModel: aboutRun(),
  releasePracticeAnswer: aboutRun(() => ({ claimedAt: 0 })),
  releasePracticeLine: aboutRun(() => ({ claimedAt: new Date(0), requestId: SAID_ID })),
  savePracticeAnswer: aboutRun(() => ({ requestId: SAID_ID, words: "Saturday." })),
  savePracticeReview: aboutRun(() => ({
    positions: [],
    review: { moment: 1, note: null, title: "Diane left", tryThis: "Ask what would work." },
  })),
  saveSaidOnCall: aboutCall({ words: "Well, it's..." }),
  seeColleaguePart: {
    input: ({ practice }, persona) => ({ runId: practice.colleagueRunOf(persona) }),
    isAboutTheirs: true,
  },
  seePractice: aboutRun(),
  seePracticeHint: aboutRun(),
  seeSituation: {
    input: ({ practice }) => ({ situationId: practice.situationId, workId: null }),
    isAboutTheirs: false,
  },
  seeWhatToShow: {
    input: ({ practice }, persona) => ({ workId: practice.askedWorkOf(persona) }),
    isAboutTheirs: true,
  },
  seeWhoToShow: aboutRun(),
  settlePracticeLine: aboutRun(() => ({ danger: null, heard: null, requestId: SAID_ID })),
  showPractice: {
    input: ({ people, practice }, persona) => ({
      runId: practice.runOf(persona),
      toId: people.maya.id,
    }),
    isAboutTheirs: true,
  },
  startPractice: {
    input: ({ practice }) => ({
      channel: "colleague",
      isHard: false,
      situationId: practice.situationId,
      workId: null,
    }),
    isAboutTheirs: false,
  },
  startReadyPractice: {
    input: () => ({ locale: "en", readyId: sofaArrivedTorn.id }),
    isAboutTheirs: false,
  },
  takePracticeBack: {
    input: ({ shownBy }, persona) => ({ shownId: shownBy(persona) }),
    isAboutTheirs: true,
  },
};
