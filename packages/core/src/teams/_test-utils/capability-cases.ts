import { randomUUID } from "node:crypto";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { SAID_ID } from "./practice-world";
import { type Persona, type TeamsWorld } from "./teams-world";

export type CapabilityCase = {
  /** Everybody who may, by hand and never worked out from the roles. */
  can: readonly Persona[];
  /** What it's asked about, in the company's Support team. */
  input: (world: TeamsWorld) => Record<string, unknown>;
  /** The same about the Warehouse, which whoever leads Support has nothing to do with. */
  elsewhere?: (world: TeamsWorld) => Record<string, unknown>;
};

const RUN = ["maya", "victor"] as const;
const WRITE = [...RUN, "writer"] as const;
const LEAD = ["elena", "leo", ...RUN] as const;

/** One for each capability of the company's. Without one, the permission test fails. */
export const TEAMS_CASES: Partial<Record<string, CapabilityCase>> = {
  addReadySituation: { can: WRITE, input: () => ({ readyId: "no-to-a-raise" }) },
  answerShownPractice: {
    can: ["leo"],
    input: ({ shownBy }) => ({ answer: "Say it's free first.", line: 0, shownId: shownBy("nina") }),
  },
  // One already added, which whoever may add it hears.
  applyPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  // Somebody already said yes to her, which whoever may answer hears.
  approvePeople: { can: LEAD, input: ({ people }) => ({ personIds: [people.nina.id] }) },
  // Ours as we wrote it needs no test, which whoever may ask hears.
  askSituationTest: {
    can: WRITE,
    input: ({ practice }) => ({ situationId: practice.situationId }),
  },
  bringBackPerson: { can: RUN, input: ({ people }) => ({ personId: people.noah.id }) },
  changeCompanySettings: { can: RUN, input: () => ({ size: 148 }) },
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
  claimSituation: { can: WRITE, input: () => ({ requestId: randomUUID() }) },
  declinePeople: { can: LEAD, input: ({ people }) => ({ personIds: [people.nina.id] }) },
  keepSituation: {
    can: WRITE,
    input: () => ({ holdId: randomUUID(), language: "en", page: null }),
  },
  listGroups: { can: LEAD, input: () => ({}) },
  listJoinLinks: { can: RUN, input: () => ({}) },
  listPeople: {
    can: LEAD,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: () => ({}),
  },
  listPeopleLists: { can: RUN, input: () => ({}) },
  listShownToMe: { can: LEAD, input: () => ({}) },
  listSituations: { can: WRITE, input: () => ({}) },
  listWaitingPeople: { can: LEAD, input: () => ({}) },
  makeGroup: { can: RUN, input: () => ({ name: `Shop ${randomUUID()}` }) },
  makeJoinLink: {
    can: ["leo", ...RUN],
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), maxPeople: 5 }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), maxPeople: 5 }),
  },
  openSituation: {
    can: WRITE,
    input: ({ practice }) => ({ isOpen: true, situationId: practice.situationId }),
  },
  readCompanySettings: { can: RUN, input: () => ({}) },
  readPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  renameGroup: {
    can: RUN,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), name: "Warehouse" }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), name: "Support" }),
  },
  // The last owner can't leave, so whoever may ask hears why and the company stays as it was.
  saveSituationPage: {
    can: WRITE,
    input: ({ practice }) => ({
      channels: ["phone", "chat"],
      page: sofaArrivedTorn.page,
      situationId: practice.situationId,
    }),
  },
  seeAi: { can: RUN, input: () => ({}) },
  seeBill: { can: ["victor"], input: () => ({}) },
  seeShownPractice: { can: ["leo"], input: ({ shownBy }) => ({ shownId: shownBy("nina") }) },
  seeSituationPage: {
    can: WRITE,
    input: ({ practice }) => ({ situationId: practice.situationId }),
  },
  seeTeamPractice: { can: LEAD, input: () => ({}) },
  setAiLimit: { can: RUN, input: () => ({ limitCents: 5000 }) },
  startPeopleList: {
    can: RUN,
    input: () => ({ fileName: "people.csv", rows: [["Name"], ["Hugo Silva"], ["Grace Lin"]] }),
  },
  // One already stopped, which whoever may stop it hears.
  stopJoinLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
  switchUse: { can: RUN, input: () => ({ on: false, what: "calls" }) },
  takeOutPerson: { can: RUN, input: ({ people }) => ({ personId: people.victor.id }) },
  undoPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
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
  claimOwnSituation: { input: () => ({ runId: randomUUID() }), isAboutTheirs: false },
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
