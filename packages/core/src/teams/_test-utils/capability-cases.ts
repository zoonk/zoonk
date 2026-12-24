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
const WRITE = [...RUN, "writer"] as const;

/** One for each capability of the company's. Without one, the permission test fails. */
export const TEAMS_CASES: Partial<Record<string, CapabilityCase>> = {
  addPoints: {
    can: WRITE,
    input: ({ refunds }) => ({ pointIds: [refunds.pointId], trainingId: refunds.trainingId }),
  },
  answerCourseQuestion: {
    can: WRITE,
    input: ({ refunds }) => ({
      answer: "We do",
      questionId: refunds.questionId,
      trainingId: refunds.trainingId,
    }),
  },
  // One already added, which whoever may add it hears.
  applyPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  approveEdition: {
    can: WRITE,
    input: ({ refunds: { editionId, trainingId } }) => ({ editionId, trainingId }),
  },
  // Somebody already said yes to her, which whoever may answer hears.
  approvePeople: { can: LEAD, input: ({ people }) => ({ personIds: [people.nina.id] }) },
  approveTraining: { can: WRITE, input: ({ refunds: { trainingId } }) => ({ trainingId }) },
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
  changeTraining: {
    can: WRITE,
    input: ({ refunds: { trainingId } }) => ({ isOpen: false, trainingId }),
  },
  declinePeople: { can: LEAD, input: ({ people }) => ({ personIds: [people.nina.id] }) },
  listGroups: { can: LEAD, input: () => ({}) },
  listJoinLinks: { can: RUN, input: () => ({}) },
  listPeople: {
    can: LEAD,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: () => ({}),
  },
  listPeopleLists: { can: RUN, input: () => ({}) },
  listPoints: { can: WRITE, input: ({ refunds: { trainingId } }) => ({ trainingId }) },
  listTrainings: { can: WRITE, input: () => ({}) },
  listWaitingPeople: { can: LEAD, input: () => ({}) },
  makeGroup: { can: RUN, input: () => ({ name: `Shop ${randomUUID()}` }) },
  makeJoinLink: {
    can: ["leo", ...RUN],
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), maxPeople: 5 }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), maxPeople: 5 }),
  },
  markLessonRead: {
    can: WRITE,
    input: ({ refunds: { lessonId, trainingId } }) => ({ lessonId, trainingId }),
  },
  readCompanySettings: { can: RUN, input: () => ({}) },
  readPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  renameGroup: {
    can: RUN,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), name: "Warehouse" }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), name: "Support" }),
  },
  // A law's, which nobody retires here, so the others still find theirs.
  retireTraining: { can: RUN, input: ({ lawTrainingId }) => ({ trainingId: lawTrainingId }) },
  seeTraining: { can: WRITE, input: ({ refunds: { trainingId } }) => ({ trainingId }) },
  settlePoints: {
    can: WRITE,
    input: ({ refunds }) => ({
      as: "open",
      pointIds: [refunds.pointId],
      trainingId: refunds.trainingId,
    }),
  },
  startBlankCourse: {
    can: WRITE,
    input: () => ({ requestId: randomUUID(), title: "Close the shop" }),
  },
  startCourse: {
    can: WRITE,
    input: () => ({ requestId: randomUUID(), title: "Refunds", words: "give refunds" }),
  },
  startPeopleList: {
    can: RUN,
    input: () => ({ fileName: "people.csv", rows: [["Name"], ["Hugo Silva"], ["Grace Lin"]] }),
  },
  // One already stopped, which whoever may stop it hears.
  stopJoinLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
  // The last owner can't leave, so whoever may ask hears why and the company stays as it was.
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
  seeMyPlace: { input: () => ({}), isAboutTheirs: false },
  seeMyWork: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  seePractice: aboutRun(),
  settlePracticeLine: aboutRun(() => ({ danger: null, heard: null, requestId: SAID_ID })),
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
