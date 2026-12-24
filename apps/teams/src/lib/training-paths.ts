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
