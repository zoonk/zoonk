import { getCompanyPath } from "./company-paths";

export const NEW_COURSE_PATH = "/courses/new";
/** The company's own AI, for whoever writes and has no Settings. */
export const WRITERS_AI_PATH = "/courses/new/your-ai";
export const DOCUMENTS_PATH = "/courses/documents";
type OfTraining = { company: string; trainingId: string };

/** One page from the first second somebody asks for it: its names, its draft, and how it goes once people have it. */
export function getCoursePath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}`);
}

export function getDraftPath({ company, trainingId }: OfTraining): string {
  return getCoursePath({ company, trainingId });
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

export function getStillRightPath({ company, trainingId }: OfTraining): string {
  return getCoursePath({ company, trainingId });
}

export function getStillRightLessonPath({
  lessonId,
  ...training
}: OfTraining & { lessonId: string }): string {
  return `${getCoursePath(training)}/still-right/${lessonId}`;
}

export function getLanguagesPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/languages`);
}

export function getTaughtPath({ company, trainingId }: OfTraining): string {
  return getCompanyPath(company, `/courses/${trainingId}/taught`);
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
  return `${getCoursePath(training)}/draft/${lessonId}`;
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
