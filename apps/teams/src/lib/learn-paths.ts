import { getCompanyPath } from "./company-paths";

/** A course as somebody takes it, by the work it was given in or an open course's own id. */
export function getGivenPath(company: string, givenId: string): string {
  return getCompanyPath(company, `/learn/${givenId}`);
}

export function getLessonPath({
  company,
  givenId,
  lessonId,
}: {
  company: string;
  givenId: string;
  lessonId: string;
}): string {
  return getCompanyPath(company, `/learn/${givenId}/${lessonId}`);
}

/** The questions they missed on another day. */
export function getReturnsPath(company: string): string {
  return getCompanyPath(company, "/again");
}

/** A conversation to practice, for something somebody gave them when there's a work. */
export function getPracticePath({
  company,
  situationId,
  workId,
}: {
  company: string;
  situationId: string;
  workId?: string;
}): string {
  return getCompanyPath(company, `/practice/${situationId}${workId ? `?work=${workId}` : ""}`);
}
