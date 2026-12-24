import { getCompanyPath } from "./company-paths";

/** The pages where a company's courses are made. How one goes for people is `/courses/<training>`. */
export const NEW_COURSE_PATH = "/courses/new";
export const DOCUMENTS_PATH = "/courses/documents";
export const OWN_AI_PATH = "/courses/new/your-ai";

type OfTraining = { company: string; trainingId: string };

export function getDraftPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/draft`);
}

/** What its documents say, and what became of each thing. */
export function getPointsPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/left-out`);
}

/** What changed since people took it, before somebody says yes. */
export function getChangesPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/changes`);
}

export function getLessonEditPath({
  lessonId,
  ...training
}: OfTraining & { lessonId: string }): string {
  return `${getDraftPath(training)}/${lessonId}`;
}

/** The page of a practice, on the way to a yes to the course that opens with it. */
export function getSituationPath({
  company,
  situationId,
  trainingId,
}: OfTraining & { situationId: string }): string {
  return getCompanyPath(company, `/practice/situation/${situationId}?course=${trainingId}`);
}

export function getProposalPath({
  company,
  proposalId,
}: {
  company: string;
  proposalId: string;
}): string {
  return getCompanyPath(company, `/approve/${proposalId}`);
}

export function getNotePath({ company, noteId }: { company: string; noteId: string }): string {
  return getCompanyPath(company, `/courses/notes/${noteId}`);
}
