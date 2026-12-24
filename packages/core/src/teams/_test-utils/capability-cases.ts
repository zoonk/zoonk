import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-case";
import { sheetOf } from "./files-of";
import { PATH_CASES } from "./path-cases";
import { PRACTICE_TEAMS_CASES } from "./practice-cases";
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

const ROOM = { at: "Albany", by: "Sam Okafor", day: "2026-04-07" };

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
  ...TRAINING_CASES,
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
  approvePeople: {
    can: LEAD,
    elsewhere: ({ people }) => ({ personIds: [people.carla.id] }),
    input: ({ people }) => ({ personIds: [people.nina.id] }),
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
  // One of a law only a person teaches, which has no course of ours to change.
  changeLawCourse: { can: RUN, input: ({ forklifts }) => ({ trainingId: forklifts.trainingId }) },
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
  // Corrected once already, which whoever may correct one hears.
  correctProof: {
    can: RUN,
    input: ({ correctedProofId }) => ({
      changes: { taughtBy: "Sam Okafor" },
      proofId: correctedProofId,
      why: "The name was wrong",
    }),
  },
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
  listCourseWords: { can: RUN, input: () => ({}) },
  listEveryProof: { can: RUN, input: () => ({}) },
  listEverythingGiven: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  // Courses and conversations are the company's, whoever leads.
  listGiveable: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listGroups: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listInspectorLinks: { can: RUN, input: () => ({}) },
  listJoinLinks: { can: RUN, input: () => ({}) },
  listPaidMinutes: { can: RUN, input: () => ({ month: "2026-04" }) },
  listPastLists: { can: RUN, input: () => ({}) },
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
  listSentCertificates: { can: RUN, input: () => ({}) },
  listTargets: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listToKeepRight: { can: WORK, input: () => ({}) },
  listWaitingPeople: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  makeGroup: { can: RUN, input: () => ({ name: `Shop ${randomUUID()}` }) },
  makeInspectorLink: { can: RUN, input: () => ({ days: 7 }) },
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
  readInspectorFile: {
    can: RUN,
    input: ({ refunds }) => ({ shown: { trainingIds: [refunds.trainingId] } }),
  },
  readLawList: { can: RUN, input: () => ({}) },
  readNotice: { can: RUN, input: () => ({}) },
  readPastTraining: { can: RUN, input: ({ pastListId }) => ({ listId: pastListId }) },
  readPeopleList: { can: RUN, input: ({ addedListId }) => ({ listId: addedListId }) },
  readRequired: {
    can: LEAD,
    elsewhere: ({ lifting }) => ({ trainingId: lifting.trainingId }),
    input: ({ refunds }) => ({ trainingId: refunds.trainingId }),
  },
  readSheets: {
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
  sayStillRight: { can: KEEP, input: ({ lifting }) => ({ trainingId: lifting.trainingId }) },
  searchMade: { can: ["maya", "victor", "writer"], input: () => ({ search: "refunds" }) },
  searchPeople: {
    can: LEAD,
    elsewhere: () => ({ search: "carla" }),
    input: () => ({ search: "n" }),
  },
  seeAi: { can: RUN, input: () => ({}) },
  seeBill: { can: ["victor"], input: () => ({}) },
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
  seeLawChange: { can: RUN, input: ({ forklifts }) => ({ trainingId: forklifts.trainingId }) },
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
  seeProofFile: {
    can: THEIR_LEAD,
    elsewhere: ({ warehouseProofId }) => ({ id: warehouseProofId }),
    input: ({ correctedProofId }) => ({ id: correctedProofId }),
  },
  seeProofFolder: { can: LEAD, input: () => ({}) },
  seeResults: { can: RUN, input: () => ({}) },
  seeSentFile: { can: RUN, input: ({ waitingCertificateId }) => ({ id: waitingCertificateId }) },
  seeToKeepRight: { can: KEEP, input: ({ refunds }) => ({ trainingId: refunds.trainingId }) },
  seeWhoLearnsAlone: { can: [...RUN, "writer"], input: () => ({}) },
  seeWorkingHours: { can: RUN, input: () => ({}) },
  sendNotice: { can: RUN, input: () => ({}) },
  setAiLimit: { can: RUN, input: () => ({ limitCents: 5000 }) },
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
  stopGiving: {
    can: ["elena", ...RUN],
    input: ({ lifting }) => ({ assignmentId: lifting.assignmentId }),
  },
  stopInspectorLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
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
  // No course of ours teaches it, so there's nothing new, which whoever may tell it hears.
  tellLawChange: { can: RUN, input: ({ forklifts }) => ({ trainingId: forklifts.trainingId }) },
  undoPastTraining: { can: RUN, input: ({ pastListId }) => ({ listId: pastListId }) },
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
