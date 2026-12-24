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

/** Where a course goes on. The conversation opens it, and once somebody began its lessons they go on with those. */
export function getNextPath({
  company,
  givenId,
  isStarted,
  lessonId,
  practice,
}: {
  company: string;
  givenId: string;
  isStarted: boolean;
  /** The first lesson left that's written. */
  lessonId: string | null;
  /** The conversation it still waits for. */
  practice: string | null;
}): string | null {
  if (practice && (!isStarted || !lessonId)) {
    return getPracticePath({ company, situationId: practice, workId: givenId });
  }

  return lessonId && getLessonPath({ company, givenId, lessonId });
}
