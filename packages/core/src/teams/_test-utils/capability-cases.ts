import { randomUUID } from "node:crypto";
import { sheetOf } from "./files-of";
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
const LEAD = ["elena", "leo", ...RUN] as const;
/** Whoever leads Support, about somebody in it. */
const THEIR_LEAD = ["leo", ...RUN] as const;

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
  give: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: (world) => giveTo(world, "Warehouse"),
    input: (world) => giveTo(world, "Support"),
  },
  listEverythingGiven: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listGroups: { can: LEAD, input: () => ({}) },
  listInspectorLinks: { can: RUN, input: () => ({}) },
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
  listSentCertificates: { can: RUN, input: () => ({}) },
  listTargets: { can: LEAD, elsewhere: () => ({}), input: () => ({}) },
  listWaitingPeople: { can: LEAD, input: () => ({}) },
  makeGroup: { can: RUN, input: () => ({ name: `Shop ${randomUUID()}` }) },
  makeInspectorLink: { can: RUN, input: () => ({ days: 7 }) },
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
  seeAi: { can: RUN, input: () => ({}) },
  seeBill: { can: ["victor"], input: () => ({}) },
  seeGroup: {
    can: LEAD.filter((persona) => persona !== "elena"),
    elsewhere: ({ groupId }) => ({ groupId: groupId("Warehouse") }),
    input: ({ groupId }) => ({ groupId: groupId("Support") }),
  },
  seeHome: { can: RUN, input: () => ({}) },
  seeLawChange: { can: RUN, input: ({ forklifts }) => ({ trainingId: forklifts.trainingId }) },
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
  seeProofFolder: { can: LEAD, input: () => ({}) },
  seeResults: { can: RUN, input: () => ({}) },
  seeWorkingHours: { can: RUN, input: () => ({}) },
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
  // One already stopped, which whoever may stop it hears.
  stopGiving: {
    can: ["elena", ...RUN],
    input: ({ lifting }) => ({ assignmentId: lifting.assignmentId }),
  },
  stopInspectorLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
  stopJoinLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
  // The last owner can't leave, so whoever may ask hears why and the company stays as it was.
  switchUse: { can: RUN, input: () => ({ on: false, what: "calls" }) },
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
