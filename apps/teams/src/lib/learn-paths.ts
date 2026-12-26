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

/** What the company wrote about a course for its people. */
export function getCompanyWordsPath(company: string, givenId: string): string {
  return `${getGivenPath(company, givenId)}/from-company`;
}

export function getReturnsPath(company: string): string {
  return getCompanyPath(company, "/again");
}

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

/** The conversation opens a course, and once somebody began its lessons they go on with those. */
export function getNextPath({
  company,
  givenId,
  isStarted,
  isWordsNext,
  lessonId,
  practice,
}: {
  company: string;
  givenId: string;
  isStarted: boolean;
  /** What the company wrote comes after its lessons, and before the last questions. */
  isWordsNext: boolean;
  lessonId: string | null;
  practice: string | null;
}): string | null {
  if (practice && (!isStarted || !lessonId)) {
    return getPracticePath({ company, situationId: practice, workId: givenId });
  }

  if (isWordsNext) {
    return getCompanyWordsPath(company, givenId);
  }

  return lessonId && getLessonPath({ company, givenId, lessonId });
}
