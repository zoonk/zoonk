import { randomUUID } from "node:crypto";
import { type CapabilityCase, type OwnCase } from "./capability-case";
import { placeAt } from "./given-course";
import { PRACTICE_OWN_CASES, PRACTICE_TEAMS_CASES } from "./practice-cases";
import { type TeamsWorld } from "./teams-world";
import { TRAINING_CASES } from "./training-cases";

const RUN = ["maya", "victor"] as const;
const LEAD = ["elena", "leo", ...RUN] as const;
/** Whoever leads Support, about somebody in it. */
const THEIR_LEAD = ["leo", ...RUN] as const;

const ROOM = { at: "Albany", by: "Sam Okafor", day: "2026-04-07" };

/** Where the photo of a signed sheet of this company is. */
export function sheetOf(organizationId: string): string {
  return `https://files.private.blob.vercel-storage.com/teams/${organizationId}/${randomUUID()}.jpg`;
}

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
  ...PRACTICE_TEAMS_CASES,
  ...TRAINING_CASES,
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
  answerLawQuestion: {
    can: RUN,
    input: () => ({ answer: { fact: "takesCards", is: true, kind: "company" } }),
  },
  // One already added, which whoever may add it hears.
  applyPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  // Somebody already said yes to her, which whoever may answer hears.
  approvePeople: {
    can: LEAD,
    elsewhere: ({ people }) => ({ personIds: [people.carla.id] }),
    input: ({ people }) => ({ personIds: [people.nina.id] }),
  },
  askOwnerToPay: { can: RUN, input: () => ({ words: "Could you add a card?" }) },
  authorizePayer: { can: ["victor"], input: () => ({}) },
  bringBackPerson: { can: RUN, input: ({ people }) => ({ personId: people.noah.id }) },
  changeCompanySettings: { can: RUN, input: () => ({ size: 148 }) },
  changeGroupPeople: {
    can: RUN,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: ({ groupId }) => ({ groupId: groupId("Support") }),
  },
  changeNoticeLine: { can: RUN, input: () => ({ line: "Ask us anything." }) },
  changeRole: {
    can: RUN,
    elsewhere: ({ people }) => ({ personId: people.carla.id, role: "learns" }),
    input: ({ people }) => ({ personId: people.noah.id, role: "learns" }),
  },
  changeWorkingHours: { can: RUN, input: () => ({ groupId: null, hours: null }) },
  declinePeople: {
    can: LEAD,
    elsewhere: ({ people }) => ({ personIds: [people.carla.id] }),
    input: ({ people }) => ({ personIds: [people.nina.id] }),
  },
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
  give: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: (world) => giveTo(world, "Warehouse"),
    input: (world) => giveTo(world, "Support"),
  },
  // Already in, which whoever may invite hears.
  inviteAgain: { can: RUN, input: ({ people }) => ({ personId: people.noah.id }) },
  listEverythingGiven: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listGroups: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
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
  listRequired: { can: RUN, input: () => ({}) },
  listRolePeople: { can: RUN, input: () => ({ role: "leads" }) },
  listRoles: { can: RUN, input: () => ({}) },
  listTargets: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listWaitingPeople: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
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
  readHistory: { can: RUN, input: () => ({}) },
  readLawList: { can: RUN, input: () => ({}) },
  readNotice: { can: RUN, input: () => ({}) },
  readPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  readRequired: {
    can: LEAD,
    elsewhere: ({ lifting }) => ({ trainingId: lifting.trainingId }),
    input: ({ refunds }) => ({ trainingId: refunds.trainingId }),
  },
  recordPlanChange: { can: ["victor"], input: () => ({ change: "canceled" }) },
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
  seeAi: { can: RUN, input: () => ({}) },
  seeBill: { can: ["victor"], input: () => ({}) },
  seeGroup: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: ({ groupId }) => ({ groupId: groupId("Support") }),
  },
  seeHome: { can: RUN, input: () => ({}) },
  seeMyTeam: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  seeOffer: { can: RUN, input: () => ({}) },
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
  seeProofFolder: { can: LEAD, input: () => ({}) },
  seeResults: { can: RUN, input: () => ({}) },
  seeWorkingHours: { can: RUN, input: () => ({}) },
  sendNotice: { can: RUN, input: () => ({}) },
  setAiLimit: { can: RUN, input: () => ({ limitCents: 5000 }) },
  setUpLaws: { can: RUN, input: () => ({ cardIds: ["us-forklifts"] }) },
  startPeopleList: {
    can: RUN,
    input: () => ({ fileName: "people.csv", rows: [["Name"], ["Hugo Silva"], ["Grace Lin"]] }),
  },
  stopGiving: {
    can: ["elena", ...RUN],
    input: ({ lifting }) => ({ assignmentId: lifting.assignmentId }),
  },
  // One already stopped, which whoever may stop it hears.
  stopJoinLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
  switchUse: { can: RUN, input: () => ({ on: false, what: "calls" }) },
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
  ...PRACTICE_OWN_CASES,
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
  countAlone: aboutCourse(),
  finishLesson: aboutLesson(() => ({ round: 1, version: 1 })),
  keepClock: aboutLesson(() => ({ state: "running" })),
  keepPlace: aboutLesson(({ refunds }) => ({
    place: placeAt(refunds.lessons[0]?.steps[1]?.id ?? ""),
    round: 1,
    version: 1,
  })),
  markNoticeRead: {
    input: () => ({ language: "en", words: "We see what you finish." }),
    isAboutTheirs: false,
  },
  openLesson: aboutLesson(() => ({ version: 1 })),
  sayItHelped: aboutCourse(() => ({ helped: true })),
  seeAnswer: {
    input: ({ noteOf }, persona) => ({ id: noteOf(persona), kind: "note" }),
    isAboutTheirs: true,
  },
  seeCourse: aboutCourse(),
  seeLesson: aboutLesson(),
  seeMyCourses: { input: () => ({}), isAboutTheirs: false },
  seeMyPlace: { input: () => ({}), isAboutTheirs: false },
  seeMyProofFolder: { input: () => ({}), isAboutTheirs: false },
  seeMyWork: {
    input: ({ refunds }, persona) => ({ workId: refunds.workOf(persona) }),
    isAboutTheirs: true,
  },
  seeNotice: { input: () => ({}), isAboutTheirs: false },
  seeReturns: { input: () => ({}), isAboutTheirs: false },
  seeToday: { input: () => ({}), isAboutTheirs: false },
  startLanguage: {
    input: ({ languageOf }, persona) => ({ workId: languageOf(persona) }),
    isAboutTheirs: true,
  },
  tickWork: { input: ({ taskOf }, persona) => ({ workId: taskOf(persona) }), isAboutTheirs: true },
};
