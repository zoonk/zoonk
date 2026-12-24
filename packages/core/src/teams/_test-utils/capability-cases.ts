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
/** Whoever leads Support, about somebody in it. */
const THEIR_LEAD = ["leo", ...RUN] as const;

const ROOM = { at: "Albany", by: "Sam Okafor", day: "2026-04-07" };

/** Where the photo of a signed sheet of this company is. */
export function sheetOf(organizationId: string): string {
  return `https://files.private.blob.vercel-storage.com/teams/${organizationId}/${randomUUID()}.jpg`;
}

/** Where the photo of somebody's own certificate is. */
export function certificateOf(whose: { organizationId: string; personId: string }): string {
  return `https://files.private.blob.vercel-storage.com/teams-people/${whose.organizationId}-${whose.personId}/${randomUUID()}.jpg`;
}

/** One for each capability of the company's. Without one, the permission test fails. */
export const TEAMS_CASES: Partial<Record<string, CapabilityCase>> = {
  // One already added, which whoever may add it hears.
  addPastTraining: { can: RUN, input: ({ pastListId }) => ({ listId: pastListId, places: {} }) },
  addSignedSheet: {
    can: THEIR_LEAD,
    elsewhere: ({ lifting, organizationId }) => ({
      sheet: sheetOf(organizationId),
      workIds: [lifting.workOf("carla")],
    }),
    input: ({ organizationId, refunds }) => ({
      sheet: sheetOf(organizationId),
      workIds: [refunds.workOf("noah")],
    }),
  },
  answerCertificate: {
    can: RUN,
    input: ({ sentCertificateId }) => ({ certificateId: sentCertificateId, counts: null }),
  },
  answerLawQuestion: {
    can: RUN,
    input: () => ({ answer: { fact: "takesCards", is: true, kind: "company" } }),
  },
  // One already added, which whoever may add it hears.
  applyPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  // Somebody already said yes to her, which whoever may answer hears.
  approvePeople: { can: LEAD, input: ({ people }) => ({ personIds: [people.nina.id] }) },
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
  // Corrected once already, which whoever may correct one hears.
  correctProof: {
    can: RUN,
    input: ({ correctedProofId }) => ({
      changes: { taughtBy: "Sam Okafor" },
      proofId: correctedProofId,
      why: "The name was wrong",
    }),
  },
  declinePeople: { can: LEAD, input: ({ people }) => ({ personIds: [people.nina.id] }) },
  excusePerson: {
    can: THEIR_LEAD,
    elsewhere: ({ lifting }) => ({
      until: "2026-06-01",
      why: null,
      workId: lifting.workOf("carla"),
    }),
    input: ({ refunds }) => ({
      until: "2026-06-01",
      why: "On leave",
      workId: refunds.workOf("priya"),
    }),
  },
  listGroups: { can: LEAD, input: () => ({}) },
  listInspectorLinks: { can: RUN, input: () => ({}) },
  listJoinLinks: { can: RUN, input: () => ({}) },
  listPeople: {
    can: LEAD,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: () => ({}),
  },
  listPeopleLists: { can: RUN, input: () => ({}) },
  listRequired: { can: RUN, input: () => ({}) },
  listSentCertificates: { can: RUN, input: () => ({}) },
  listWaitingPeople: { can: LEAD, input: () => ({}) },
  makeGroup: { can: RUN, input: () => ({ name: `Shop ${randomUUID()}` }) },
  makeInspectorLink: { can: RUN, input: () => ({ days: 7 }) },
  makeJoinLink: {
    can: ["leo", ...RUN],
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), maxPeople: 5 }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), maxPeople: 5 }),
  },
  readCompanySettings: { can: RUN, input: () => ({}) },
  readInspectorFile: {
    can: RUN,
    input: ({ refunds }) => ({ shown: { trainingIds: [refunds.trainingId] } }),
  },
  readLawList: { can: RUN, input: () => ({}) },
  readPastTraining: { can: RUN, input: ({ pastListId }) => ({ listId: pastListId }) },
  readPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  readRequired: { can: LEAD, input: ({ refunds }) => ({ trainingId: refunds.trainingId }) },
  recordTaught: {
    can: THEIR_LEAD,
    elsewhere: ({ lifting, people }) => ({
      ...ROOM,
      personIds: [people.carla.id],
      trainingId: lifting.trainingId,
    }),
    input: ({ people, refunds }) => ({
      ...ROOM,
      personIds: [people.marcus.id],
      trainingId: refunds.trainingId,
    }),
  },
  renameGroup: {
    can: RUN,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), name: "Warehouse" }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), name: "Support" }),
  },
  saveLawPart: {
    can: RUN,
    input: ({ forklifts, people }) => ({
      answererId: people.elena.id,
      trainingId: forklifts.trainingId,
    }),
  },
  seeProofFolder: { can: LEAD, input: () => ({}) },
  setUpLaws: { can: RUN, input: () => ({ cardIds: ["us-forklifts"] }) },
  startPastTraining: {
    can: RUN,
    input: () => ({
      fileName: "2025.csv",
      rows: [
        ["Name", "Course", "Completed"],
        ["Nina Park", "Fire safety", "2025-10-04"],
      ],
    }),
  },
  startPeopleList: {
    can: RUN,
    input: () => ({ fileName: "people.csv", rows: [["Name"], ["Hugo Silva"], ["Grace Lin"]] }),
  },
  stopInspectorLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
  // One already stopped, which whoever may stop it hears.
  stopJoinLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
  // The last owner can't leave, so whoever may ask hears why and the company stays as it was.
  takeOutPerson: { can: RUN, input: ({ people }) => ({ personId: people.victor.id }) },
  undoPastTraining: { can: RUN, input: ({ pastListId }) => ({ listId: pastListId }) },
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
  answerQuestionToMe: {
    input: ({ questionTo }, persona) => ({ answer: "By phone.", questionId: questionTo(persona) }),
    isAboutTheirs: true,
  },
  askAboutTraining: {
    input: ({ forklifts, people }) => ({
      showsName: true,
      toId: people.elena.id,
      trainingId: forklifts.trainingId,
      words: "Who checks the brakes?",
    }),
    isAboutTheirs: false,
  },
  claimPracticeLine: aboutRun(() => ({ requestId: randomUUID(), text: "When do you need it?" })),
  claimPracticeReview: aboutRun(),
  dropPracticeLine: aboutRun(() => ({ position: 1 })),
  endPractice: aboutRun(),
  goBackInPractice: aboutRun(() => ({ position: 1 })),
  readPracticeForModel: aboutRun(),
  savePracticeAnswer: aboutRun(() => ({ requestId: SAID_ID, words: "Saturday." })),
  savePracticeReview: aboutRun(() => ({
    positions: [],
    review: { moment: 1, note: null, title: "Diane left", tryThis: "Ask what would work." },
  })),
  seeMyCertificates: { input: () => ({}), isAboutTheirs: false },
  seeMyPlace: { input: () => ({}), isAboutTheirs: false },
  seeMyProofFolder: { input: () => ({}), isAboutTheirs: false },
  seeMyWork: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  seePractice: aboutRun(),
  seeQuestionsToMe: { input: () => ({}), isAboutTheirs: false },
  seeWhatsLeft: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  sendCertificate: {
    input: ({ organizationId, people }, persona) => ({
      file: certificateOf({ organizationId, personId: people[persona].id }),
      said: { doneOn: "2025-10-04", givenBy: null, title: "First aid", validUntil: null },
    }),
    isAboutTheirs: false,
  },
  settlePracticeLine: aboutRun(() => ({ danger: null, heard: null, requestId: SAID_ID })),
  signPolicy: {
    input: ({ refunds }, persona) => ({
      how: "tap",
      name: "Somebody",
      textHash: "other words",
      workId: refunds.workOf(persona),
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
};
