import { getCompanyPath } from "./company-paths";

export const NEW_COURSE_PATH = "/courses/new";
export const DOCUMENTS_PATH = "/courses/documents";
export const DOCUMENT_PARAM = "document";
export const OWN_AI_PATH = "/courses/new/your-ai";

type OfTraining = { company: string; trainingId: string };

/** One page from the first second somebody asks for it: its names, its draft, and how it goes once people have it. */
export function getCoursePath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}`);
}

export function getDraftPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/draft`);
}

export function getCourseFromPath(company: string, documentId: string): string {
  return getCompanyPath(company, `${NEW_COURSE_PATH}?${DOCUMENT_PARAM}=${documentId}`);
}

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

export function getDocumentFilePath({
  company,
  documentId,
}: {
  company: string;
  documentId: string;
}): string {
  return `/api/documents/${company}/${documentId}`;
}

export function getPointsPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/left-out`);
}

export function getStillRightPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/still-right`);
}

export function getStillRightLessonPath({
  lessonId,
  ...training
}: OfTraining & { lessonId: string }): string {
  return `${getStillRightPath(training)}/${lessonId}`;
}

export function getLanguagesPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/languages`);
}

export function getTaughtPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/taught`);
}

export function getChangesPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/changes`);
}

/** As people will get it. */
export function getLessonTryPath({
  lessonId,
  ...training
}: OfTraining & { lessonId: string }): string {
  return `${getCoursePath(training)}/try/${lessonId}`;
}

export function getLessonEditPath({
  lessonId,
  ...training
}: OfTraining & { lessonId: string }): string {
  return `${getDraftPath(training)}/${lessonId}`;
}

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
