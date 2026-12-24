import { randomUUID } from "node:crypto";
import { placeAt } from "./given-course";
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

/** Refunds, to one of its teams, by a day far off. */
function giveTo({ groupId, refunds }: TeamsWorld, group: "Support" | "Warehouse") {
  return {
    by: { day: "2099-01-08", kind: "day" },
    everyMonths: null,
    to: { groupIds: [groupId(group)], kind: "some", personIds: [] },
    what: { kind: "training", trainingId: refunds.trainingId },
    whoeverJoins: true,
  };
}

/** One for each capability of the company's. Without one, the permission test fails. */
export const TEAMS_CASES: Partial<Record<string, CapabilityCase>> = {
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
  changeWorkingHours: { can: RUN, input: () => ({ groupId: null, hours: null }) },
  declinePeople: { can: LEAD, input: ({ people }) => ({ personIds: [people.nina.id] }) },
  give: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: (world) => giveTo(world, "Warehouse"),
    input: (world) => giveTo(world, "Support"),
  },
  listEverythingGiven: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listGroups: { can: LEAD, input: () => ({}) },
  listJoinLinks: { can: RUN, input: () => ({}) },
  listPaidMinutes: { can: RUN, input: () => ({ month: "2026-04" }) },
  listPeople: {
    can: LEAD,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: () => ({}),
  },
  listPeopleLists: { can: RUN, input: () => ({}) },
  listProgress: {
    can: LEAD,
    elsewhere: ({ lifting }) => ({ trainingId: lifting.trainingId }),
    input: ({ refunds }) => ({ trainingId: refunds.trainingId }),
  },
  listTargets: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listWaitingPeople: { can: LEAD, input: () => ({}) },
  makeGroup: { can: RUN, input: () => ({ name: `Shop ${randomUUID()}` }) },
  makeJoinLink: {
    can: ["leo", ...RUN],
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), maxPeople: 5 }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), maxPeople: 5 }),
  },
  openPerson: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: ({ people }) => ({ personId: people.carla.id }),
    input: ({ people }) => ({ personId: people.nina.id }),
  },
  previewGiving: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: (world) => ({
      to: giveTo(world, "Warehouse").to,
      what: giveTo(world, "Support").what,
    }),
    input: (world) => ({ to: giveTo(world, "Support").to, what: giveTo(world, "Support").what }),
  },
  readCompanySettings: { can: RUN, input: () => ({}) },
  readPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  renameGroup: {
    can: RUN,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), name: "Warehouse" }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), name: "Support" }),
  },
  seeGroup: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: ({ groupId }) => ({ groupId: groupId("Support") }),
  },
  seeHome: { can: RUN, input: () => ({}) },
  seeMyTeam: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  seePerson: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: ({ people }) => ({ personId: people.carla.id }),
    input: ({ people }) => ({ personId: people.nina.id }),
  },
  seeProgress: {
    can: LEAD,
    elsewhere: ({ lifting }) => ({ trainingId: lifting.trainingId }),
    input: ({ refunds }) => ({ trainingId: refunds.trainingId }),
  },
  seeResults: { can: RUN, input: () => ({}) },
  seeWorkingHours: { can: RUN, input: () => ({}) },
  startPeopleList: {
    can: RUN,
    input: () => ({ fileName: "people.csv", rows: [["Name"], ["Hugo Silva"], ["Grace Lin"]] }),
  },
  // One already stopped, which whoever may stop it hears.
  stopGiving: {
    can: ["elena", ...RUN],
    input: ({ lifting }) => ({ assignmentId: lifting.assignmentId }),
  },
  stopJoinLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
  // The last owner can't leave, so whoever may ask hears why and the company stays as it was.
  takeOutPerson: { can: RUN, input: ({ people }) => ({ personId: people.victor.id }) },
  undoPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  writeToPeople: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: ({ people, refunds }) => ({
      about: { id: refunds.trainingId, kind: "training" },
      personIds: [people.carla.id],
      words: "Is anything in your way?",
    }),
    input: ({ people, refunds }) => ({
      about: { id: refunds.trainingId, kind: "training" },
      personIds: [people.nina.id],
      words: "Is anything in your way?",
    }),
  },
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

type More = (world: TeamsWorld) => Record<string, unknown>;

/** The course somebody gave them, and one lesson of it. */
function aboutCourse(more: More = () => ({})): OwnCase {
  return {
    input: (world, persona) => ({ ...more(world), givenId: world.refunds.workOf(persona) }),
    isAboutTheirs: true,
  };
}

function aboutLesson(more: More = () => ({})): OwnCase {
  return aboutCourse((world) => ({ ...more(world), lessonId: world.refunds.lessons[0]?.id }));
}

export const OWN_CASES: Partial<Record<string, OwnCase>> = {
  answerLesson: aboutLesson(({ refunds }) => ({
    answer: { kind: "check", optionId: "a" },
    attemptId: randomUUID(),
    round: 1,
    stepId: refunds.lessons[0]?.steps[1]?.id,
    version: 1,
  })),
  answerReturn: {
    input: ({ partOf, refunds }, persona) => ({
      answer: { kind: "check", optionId: "a" },
      attemptId: randomUUID(),
      partId: partOf(persona),
      stepId: refunds.lessons[0]?.steps[1]?.id,
    }),
    isAboutTheirs: true,
  },
  claimPracticeLine: aboutRun(() => ({ requestId: randomUUID(), text: "When do you need it?" })),
  claimPracticeReview: aboutRun(),
  countAlone: aboutCourse(),
  dropPracticeLine: aboutRun(() => ({ position: 1 })),
  endPractice: aboutRun(),
  finishLesson: aboutLesson(() => ({ round: 1, version: 1 })),
  goBackInPractice: aboutRun(() => ({ position: 1 })),
  keepClock: aboutLesson(() => ({ state: "running" })),
  keepPlace: aboutLesson(({ refunds }) => ({
    place: placeAt(refunds.lessons[0]?.steps[1]?.id ?? ""),
    round: 1,
    version: 1,
  })),
  openLesson: aboutLesson(() => ({ version: 1 })),
  readPracticeForModel: aboutRun(),
  savePracticeAnswer: aboutRun(() => ({ requestId: SAID_ID, words: "Saturday." })),
  savePracticeReview: aboutRun(() => ({
    positions: [],
    review: { moment: 1, note: null, title: "Diane left", tryThis: "Ask what would work." },
  })),
  sayItHelped: aboutCourse(() => ({ helped: true })),
  seeAnswer: {
    input: ({ noteOf }, persona) => ({ id: noteOf(persona), kind: "note" }),
    isAboutTheirs: true,
  },
  seeCourse: aboutCourse(),
  seeLesson: aboutLesson(),
  seeMyCourses: { input: () => ({}), isAboutTheirs: false },
  seeMyPlace: { input: () => ({}), isAboutTheirs: false },
  seeMyWork: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  seePractice: aboutRun(),
  seeReturns: { input: () => ({}), isAboutTheirs: false },
  seeToday: { input: () => ({}), isAboutTheirs: false },
  settlePracticeLine: aboutRun(() => ({ danger: null, heard: null, requestId: SAID_ID })),
  startLanguage: {
    input: ({ languageOf }, persona) => ({ workId: languageOf(persona) }),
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
  tickWork: { input: ({ taskOf }, persona) => ({ workId: taskOf(persona) }), isAboutTheirs: true },
};
