import { getCompanyPath } from "./company-paths";

/** The pages where a company's courses are made. How one goes for people is `/courses/<training>`. */
export const NEW_COURSE_PATH = "/courses/new";
export const DOCUMENTS_PATH = "/courses/documents";
/** The document New course opens with, picked for it. */
export const DOCUMENT_PARAM = "document";
export const OWN_AI_PATH = "/courses/new/your-ai";

type OfTraining = { company: string; trainingId: string };

export function getDraftPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/draft`);
}

/** New course, with one of the company's documents already picked. */
export function getCourseFromPath(company: string, documentId: string): string {
  return getCompanyPath(company, `${NEW_COURSE_PATH}?${DOCUMENT_PARAM}=${documentId}`);
}

/** A page of a document: by its number, or where a rule of a course is. */
export function getDocumentPath({
  company,
  documentId,
  page,
  pointId,
}: {
  company: string;
  documentId: string;
  page?: number;
  pointId?: string;
}): string {
  const query = new URLSearchParams({
    ...(page && { page: String(page) }),
    ...(pointId && { rule: pointId }),
  }).toString();

  return getCompanyPath(company, `${DOCUMENTS_PATH}/${documentId}${query ? `?${query}` : ""}`);
}

/** The file as somebody sent it. */
export function getDocumentFilePath({
  company,
  documentId,
}: {
  company: string;
  documentId: string;
}): string {
  return `/api/documents/${company}/${documentId}`;
}

/** What its documents say, and what became of each thing. */
export function getPointsPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/left-out`);
}

/** Where whoever keeps a course right reads it again and says so. */
export function getStillRightPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/still-right`);
}

/** One of its lessons whole, for whoever keeps it right. */
export function getStillRightLessonPath({
  lessonId,
  ...training
}: OfTraining & { lessonId: string }): string {
  return `${getStillRightPath(training)}/${lessonId}`;
}

/** Who was in the room when somebody taught it in person. */
export function getTaughtPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/taught`);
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
