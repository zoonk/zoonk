import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-case";
import { PATH_CASES } from "./path-cases";
import { PRACTICE_TEAMS_CASES } from "./practice-cases";
import { REQUIRED_CASES } from "./required-cases";
import { type TeamsWorld } from "./teams-world";
import { TRAINING_CASES } from "./training-cases";

const RUN = ["maya", "victor"] as const;
const LEAD = ["elena", "leo", ...RUN] as const;
/** Whoever leads Support, about somebody in it. */
const THEIR_LEAD = ["leo", ...RUN] as const;

/** Whoever keeps every course there right, and whoever runs it. */
const KEEP = [...RUN, "writer"] as const;
/** Everybody but whoever left or waits for a yes. */
const WORK = ["carla", "elena", "leo", "marcus", "nina", "noah", "priya", ...KEEP] as const;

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
  ...PATH_CASES,
  ...PRACTICE_TEAMS_CASES,
  ...REQUIRED_CASES,
  ...TRAINING_CASES,
  // One already added, which whoever may add it hears.
  applyPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  // Somebody already said yes to her, which whoever may answer hears.
  approvePeople: {
    can: LEAD,
    elsewhere: ({ people }) => ({ personIds: [people.carla.id] }),
    input: ({ people }) => ({ personIds: [people.nina.id] }),
  },
  askForFix: {
    can: KEEP,
    input: ({ lifting }) => ({
      noteId: randomUUID(),
      trainingId: lifting.trainingId,
      words: "Two people lift from 40 pounds now.",
    }),
  },
  askOwnerToPay: { can: RUN, input: () => ({ words: "Could you add a card?" }) },
  authorizePayer: { can: ["victor"], input: () => ({}) },
  bringBackPerson: { can: RUN, input: ({ people }) => ({ personId: people.noah.id }) },
  changeCompanySettings: { can: RUN, input: () => ({ size: 148 }) },
  changeDay: {
    can: ["elena", ...RUN],
    input: ({ lifting }) => ({
      assignmentId: lifting.assignmentId,
      by: { day: "2099-01-08", kind: "day" },
    }),
  },
  changeGroupPeople: {
    can: RUN,
    elsewhere: ({ groupId }) => ({ groups: [{ groupId: groupId("Warehouse") }] }),
    input: ({ groupId }) => ({ groups: [{ groupId: groupId("Support") }] }),
  },
  changeLastDay: { can: RUN, input: ({ people }) => ({ day: null, personId: people.noah.id }) },
  changeLogo: { can: RUN, input: () => ({ logo: null }) },
  changeNoticeLine: { can: RUN, input: () => ({ line: "Ask us anything." }) },
  changeRole: {
    can: RUN,
    elsewhere: ({ people }) => ({ personId: people.carla.id, role: "learns" }),
    input: ({ people }) => ({ personId: people.noah.id, role: "learns" }),
  },
  changeTheirDay: {
    can: THEIR_LEAD,
    elsewhere: ({ lifting }) => ({ day: null, workId: lifting.workOf("carla") }),
    input: ({ refunds }) => ({ day: null, workId: refunds.workOf("noah") }),
  },
  changeWhoLearnsAlone: { can: RUN, input: () => ({ who: "nobody" }) },
  changeWorkingHours: { can: RUN, input: () => ({ groupId: null, hours: null }) },
  declinePeople: {
    can: LEAD,
    elsewhere: ({ people }) => ({ personIds: [people.carla.id] }),
    input: ({ people }) => ({ personIds: [people.nina.id] }),
  },
  give: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: (world) => giveTo(world, "Warehouse"),
    input: (world) => giveTo(world, "Support"),
  },
  // Already in, which whoever may invite hears.
  inviteAgain: { can: RUN, input: ({ people }) => ({ personId: people.noah.id }) },
  listCourseWords: { can: RUN, input: () => ({}) },
  listEveryProof: { can: RUN, input: () => ({}) },
  listEverythingGiven: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  // Courses and conversations are the company's, whoever leads.
  listGiveable: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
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
  listRolePeople: { can: RUN, input: () => ({ role: "leads" }) },
  listRoles: { can: RUN, input: () => ({}) },
  listTargets: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listToKeepRight: { can: WORK, input: () => ({}) },
  listWaitingPeople: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listWhoLeft: { can: RUN, input: () => ({}) },
  makeGroup: { can: RUN, input: () => ({ name: `Shop ${randomUUID()}` }) },
  makeJoinLink: {
    can: ["leo", ...RUN],
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), maxPeople: 5 }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), maxPeople: 5 }),
  },
  markClosed: { can: ["victor"], input: () => ({}) },
  openAgain: { can: ["victor"], input: () => ({}) },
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
  readNotice: { can: RUN, input: () => ({}) },
  readPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  recordPlanChange: { can: ["victor"], input: () => ({ change: "canceled" }) },
  renameGroup: {
    can: RUN,
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse"), name: "Warehouse" }),
    input: ({ groupId }) => ({ groupId: groupId("Support"), name: "Support" }),
  },
  sayStillRight: { can: KEEP, input: ({ lifting }) => ({ trainingId: lifting.trainingId }) },
  searchMade: { can: ["maya", "victor", "writer"], input: () => ({ search: "refunds" }) },
  searchPeople: {
    can: LEAD,
    elsewhere: () => ({ search: "carla" }),
    input: () => ({ search: "n" }),
  },
  seeAi: { can: RUN, input: () => ({}) },
  seeBill: { can: ["victor"], input: () => ({}) },
  seeChat: { can: RUN, input: () => ({}) },
  seeClosing: { can: RUN, input: () => ({}) },
  seeDayOne: { can: RUN, input: () => ({}) },
  seeGiving: {
    can: ["elena", ...RUN],
    input: ({ lifting }) => ({ assignmentId: lifting.assignmentId }),
  },
  seeGroup: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: ({ groupId }) => ({ groupId: groupId("Support") }),
  },
  seeHome: { can: RUN, input: () => ({}) },
  seeLogoFolder: { can: RUN, input: () => ({}) },
  seeMyTeam: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  seeOffer: { can: RUN, input: () => ({}) },
  seePerson: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: ({ people }) => ({ personId: people.carla.id }),
    input: ({ people }) => ({ personId: people.nina.id }),
  },
  seePlace: { can: RUN, input: ({ people }) => ({ personId: people.noah.id }) },
  seeProgress: {
    can: LEAD,
    elsewhere: ({ lifting }) => ({ trainingId: lifting.trainingId }),
    input: ({ refunds }) => ({ trainingId: refunds.trainingId }),
  },
  seeResults: { can: RUN, input: () => ({}) },
  seeToKeepRight: { can: KEEP, input: ({ refunds }) => ({ trainingId: refunds.trainingId }) },
  seeWhoLearnsAlone: { can: [...RUN, "writer"], input: () => ({}) },
  seeWorkingHours: { can: RUN, input: () => ({}) },
  sendNotice: { can: RUN, input: () => ({}) },
  // It has two teams, which whoever runs it hears.
  sendToChat: {
    can: RUN,
    input: ({ refunds }) => ({
      maxPeople: 5,
      teamName: "Team",
      what: { kind: "training", trainingId: refunds.trainingId },
    }),
  },
  setAiLimit: { can: RUN, input: () => ({ limitCents: 5000 }) },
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
  // Their team gives it to them, so it isn't theirs alone to take back, which whoever leads them hears.
  takeBack: {
    can: THEIR_LEAD,
    elsewhere: ({ lifting }) => ({ workId: lifting.workOf("carla") }),
    input: ({ refunds }) => ({ workId: refunds.workOf("noah") }),
  },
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
