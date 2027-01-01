import "server-only";
import { askOwn } from "@zoonk/core/teams/access/run-own-capability";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { seeOwnAi } from "@zoonk/core/teams/ai/own-ai";
import { listDocuments } from "@zoonk/core/teams/documents/list-documents";
import { seeDocumentPage } from "@zoonk/core/teams/documents/see-document-page";
import { listNotes, seeNote } from "@zoonk/core/teams/notes/answer-notes";
import { listProposals, seeProposal } from "@zoonk/core/teams/proposals/see-proposals";
import { listGoing } from "@zoonk/core/teams/trainings/list-going";
import { listPoints } from "@zoonk/core/teams/trainings/list-points";
import { listTrainings } from "@zoonk/core/teams/trainings/list-trainings";
import { seeCourseChanges } from "@zoonk/core/teams/trainings/see-course-changes";
import { seeTraining } from "@zoonk/core/teams/trainings/see-training";
import { seeWritingCost } from "@zoonk/core/teams/trainings/see-writing-cost";
import { countLessonsToAdd } from "@zoonk/core/teams/trainings/write-points";

type OfTraining = { company: string; trainingId: string };

/** Only whoever writes for the company gets an answer. */
export async function getTrainings(company: string) {
  "use cache: private";
  return askTeams(listTrainings, { company, input: {} });
}

/** How each goes, for whoever leads people. */
export async function getGoing(company: string) {
  "use cache: private";
  return askTeams(listGoing, { company, input: {} });
}

export async function getTraining({ company, trainingId }: OfTraining) {
  "use cache: private";
  return askTeams(seeTraining, { company, input: { trainingId } });
}

export async function getPoints({ company, trainingId }: OfTraining) {
  "use cache: private";
  return askTeams(listPoints, { company, input: { trainingId } });
}

/** Null when none can be yet. */
export async function getLessonsToAdd({
  company,
  pointIds,
  trainingId,
}: OfTraining & { pointIds: string[] }): Promise<number | null> {
  "use cache: private";
  const counted = await askTeams(countLessonsToAdd, { company, input: { pointIds, trainingId } });
  return counted.status === "ready" ? counted.data.lessons : null;
}

export async function getCourseChanges({ company, trainingId }: OfTraining) {
  "use cache: private";
  return askTeams(seeCourseChanges, { company, input: { trainingId } });
}

/** With `trainingId`, what it costs to write in that one. */
export async function getWritingCost({
  company,
  trainingId,
}: {
  company: string;
  trainingId?: string;
}) {
  "use cache: private";
  return askTeams(seeWritingCost, { company, input: { trainingId } });
}

export async function getDocuments(company: string) {
  "use cache: private";
  return askTeams(listDocuments, { company, input: {} });
}

export async function getDocumentPage({
  company,
  ...input
}: {
  company: string;
  documentId: string;
  page?: number;
  pointId?: string;
}) {
  "use cache: private";
  return askTeams(seeDocumentPage, { company, input });
}

export async function getProposals(company: string) {
  "use cache: private";
  return askTeams(listProposals, { company, input: {} });
}

export async function getProposal({
  company,
  proposalId,
}: {
  company: string;
  proposalId: string;
}) {
  "use cache: private";
  return askTeams(seeProposal, { company, input: { proposalId } });
}

export async function getNotes(company: string) {
  "use cache: private";
  return askOwn(listNotes, { company, input: {} });
}

export async function getNote({ company, noteId }: { company: string; noteId: string }) {
  "use cache: private";
  return askOwn(seeNote, { company, input: { noteId } });
}

export async function getOwnAi(company: string) {
  "use cache: private";
  return askTeams(seeOwnAi, { company, input: {} });
}
