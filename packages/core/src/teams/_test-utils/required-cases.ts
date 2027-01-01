import { randomUUID } from "node:crypto";
import { type CapabilityCase } from "./capability-case";
import { sheetOf } from "./files-of";

const RUN = ["maya", "victor"] as const;
const LEAD = ["elena", "leo", ...RUN] as const;
const THEIR_LEAD = ["leo", ...RUN] as const;
const ROOM = { at: "Albany", by: "Sam Okafor", day: "2026-04-07" };

export const REQUIRED_CASES: Partial<Record<string, CapabilityCase>> = {
  addLaw: { can: RUN, input: () => ({ cardId: "us-forklifts" }) },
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
  // One of a law only a person teaches, which has no course of ours to change.
  changeLawCourse: { can: RUN, input: ({ forklifts }) => ({ trainingId: forklifts.trainingId }) },
  // It has only one, so whoever may hears why.
  changeLawSchedule: {
    can: RUN,
    input: ({ forklifts }) => ({ schedule: null, trainingId: forklifts.trainingId }),
  },
  correctProof: {
    can: RUN,
    input: ({ correctedProofId }) => ({
      changes: { taughtBy: "Sam Okafor" },
      proofId: correctedProofId,
      why: "The name was wrong",
    }),
  },
  countLooseRecords: {
    can: RUN,
    input: ({ forklifts }) => ({
      title: "Forklift basics",
      trainingId: forklifts.trainingId,
      why: "It counts for Forklifts",
    }),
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
  // Added already, so whoever may hears why.
  keepPastList: { can: RUN, input: ({ pastListId }) => ({ isKept: true, listId: pastListId }) },
  listInspectorLinks: { can: RUN, input: () => ({}) },
  listPastLists: { can: RUN, input: () => ({}) },
  listRequired: { can: RUN, input: () => ({}) },
  listSentCertificates: { can: RUN, input: () => ({}) },
  makeInspectorLink: { can: RUN, input: () => ({ days: 7 }) },
  readInspectorFile: {
    can: RUN,
    input: ({ refunds }) => ({ shown: { trainingIds: [refunds.trainingId] } }),
  },
  readLawList: { can: RUN, input: () => ({}) },
  readPastTraining: { can: RUN, input: ({ pastListId }) => ({ listId: pastListId }) },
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
  saveLawPart: {
    can: RUN,
    input: ({ forklifts, people }) => ({
      answererId: people.elena.id,
      trainingId: forklifts.trainingId,
    }),
  },
  sayWhoIsOnList: {
    can: RUN,
    input: ({ pastListId, people }) => ({
      listId: pastListId,
      personId: people.nina.id,
      strangerId: "somebody else",
    }),
  },
  seeLaw: { can: RUN, input: () => ({ cardId: "us-forklifts" }) },
  seeLawChange: { can: RUN, input: ({ forklifts }) => ({ trainingId: forklifts.trainingId }) },
  seeModelText: { can: RUN, input: ({ forklifts }) => ({ trainingId: forklifts.trainingId }) },
  seeProofFile: {
    can: THEIR_LEAD,
    elsewhere: ({ warehouseProofId }) => ({ id: warehouseProofId }),
    input: ({ correctedProofId }) => ({ id: correctedProofId }),
  },
  seeProofFolder: { can: LEAD, input: () => ({}) },
  seeRecord: {
    can: RUN,
    input: ({ people, refunds }) => ({ personId: people.noah.id, trainingId: refunds.trainingId }),
  },
  seeSentFile: { can: RUN, input: ({ waitingCertificateId }) => ({ id: waitingCertificateId }) },
  startPastTraining: {
    can: RUN,
    input: () => ({
      fileName: "2025.csv",
      sheets: [
        {
          name: null,
          rows: [
            ["Name", "Course", "Completed"],
            ["Nina Park", "Fire safety", "2025-10-04"],
          ],
        },
      ],
    }),
  },
  // Nobody is on it.
  startStrangers: { can: RUN, input: ({ pastListId }) => ({ listId: pastListId }) },
  stopInspectorLink: { can: RUN, input: () => ({ linkId: randomUUID() }) },
  // No course of ours teaches it, so there's nothing new, which whoever may tell it hears.
  tellLawChange: { can: RUN, input: ({ forklifts }) => ({ trainingId: forklifts.trainingId }) },
  tickDuty: {
    can: RUN,
    input: ({ forklifts }) => ({
      askId: "certification",
      isDone: true,
      trainingId: forklifts.trainingId,
    }),
  },
  undoPastTraining: { can: RUN, input: ({ pastListId }) => ({ listId: pastListId }) },
};
