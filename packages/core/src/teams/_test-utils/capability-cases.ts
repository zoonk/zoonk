import { randomUUID } from "node:crypto";
import { type Persona, SAID_ID, type TeamsWorld } from "./teams-world";

export type CapabilityCase = {
  /** Everybody who may, by hand and never worked out from the roles. */
  can: readonly Persona[];
  /** What it's asked about, in the company's Support team. */
  input: (world: TeamsWorld) => Record<string, unknown>;
  /** The same about the Warehouse, which whoever leads Support has nothing to do with. */
  elsewhere?: (world: TeamsWorld) => Record<string, unknown>;
};

const RUN = ["maya", "victor"] as const;
const LEAD = ["elena", "leo", ...RUN] as const;

/** One for each capability of the company's. Without one, the permission test fails. */
export const TEAMS_CASES: Partial<Record<string, CapabilityCase>> = {
  answerShownPractice: {
    can: ["leo"],
    input: ({ shownBy }) => ({ answer: "Say it's free first.", line: 0, shownId: shownBy("nina") }),
  },
  bringBackPerson: { can: RUN, input: ({ people }) => ({ personId: people.noah.id }) },
  changeGroupPeople: {
    can: RUN,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: ({ groupId }) => ({ groupId: groupId("Support") }),
  },
  changeRole: {
    can: RUN,
    elsewhere: ({ people }) => ({ personId: people.carla.id, role: "learns" }),
    input: ({ people }) => ({ personId: people.noah.id, role: "learns" }),
  },
  listGroups: { can: LEAD, input: () => ({}) },
  listPeople: {
    can: LEAD,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: () => ({}),
  },
  listShownToMe: { can: LEAD, input: () => ({}) },
  makeGroup: { can: RUN, input: () => ({ name: `Shop ${randomUUID()}` }) },
  renameGroup: {
    can: RUN,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), name: "Warehouse" }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), name: "Support" }),
  },
  // The last owner can't leave, so whoever may ask hears why and the company stays as it was.
  seeShownPractice: { can: ["leo"], input: ({ shownBy }) => ({ shownId: shownBy("nina") }) },
  takeOutPerson: { can: RUN, input: ({ people }) => ({ personId: people.victor.id }) },
};

export type OwnCase = {
  /** Asked by whoever it's about. */
  input: (world: TeamsWorld, persona: Persona) => Record<string, unknown>;
  /** Whether it names something that somebody else has too, so a colleague's id can be tried. */
  isAboutTheirs: boolean;
};

/** Any of these about a run: a colleague's isn't there. */
function aboutRun(more: () => Record<string, unknown> = () => ({})): OwnCase {
  return {
    input: ({ practice }, persona) => ({ runId: practice.runOf(persona), ...more() }),
    isAboutTheirs: true,
  };
}

export const OWN_CASES: Partial<Record<string, OwnCase>> = {
  claimPracticeLine: aboutRun(() => ({ requestId: randomUUID(), text: "When do you need it?" })),
  claimPracticeReview: aboutRun(),
  dropPracticeLine: aboutRun(() => ({ position: 1 })),
  endPractice: aboutRun(),
  goBackInPractice: aboutRun(() => ({ position: 1 })),
  listMyPractices: { input: () => ({}), isAboutTheirs: false },
  listMyShown: { input: () => ({}), isAboutTheirs: false },
  readPracticeForModel: aboutRun(),
  savePracticeAnswer: aboutRun(() => ({ requestId: SAID_ID, words: "Saturday." })),
  savePracticeReview: aboutRun(() => ({
    positions: [],
    review: { moment: 1, note: null, title: "Diane left", tryThis: "Ask what would work." },
  })),
  seeColleaguePart: {
    input: ({ practice }, persona) => ({ runId: practice.colleagueRunOf(persona) }),
    isAboutTheirs: true,
  },
  seeMyPlace: { input: () => ({}), isAboutTheirs: false },
  seeMyWork: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  seePractice: aboutRun(),
  seeSituation: {
    input: ({ practice }) => ({ situationId: practice.situationId }),
    isAboutTheirs: false,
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
  takePracticeBack: {
    input: ({ shownBy }, persona) => ({ shownId: shownBy(persona) }),
    isAboutTheirs: true,
  },
};
