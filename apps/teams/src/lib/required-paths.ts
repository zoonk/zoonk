import { getCompanyPath } from "./company-paths";

/** Everything a law or the company makes its people do. */
export function getRequiredPath(company: string, path = ""): string {
  return getCompanyPath(company, `/required${path}`);
}

export function getRequirementPath(company: string, trainingId: string, path = ""): string {
  return getRequiredPath(company, `/${trainingId}${path}`);
}

/** A law's course as we wrote it, before the company sets it up. */
export function getReadyLawPath(company: string, cardId: string): string {
  return getRequiredPath(company, `/law/${cardId}`);
}

/** One of its lessons by its place, from 1, which is the same in every language it's in. */
export function getLawLessonPath({
  cardId,
  company,
  place,
}: {
  cardId: string;
  company: string;
  place: number;
}): string {
  return `${getReadyLawPath(company, cardId)}/lessons/${place}`;
}

/** What's left of something somebody was given, once its lessons are over. */
export function getFinishPath(company: string, workId: string): string {
  return getCompanyPath(company, `/finish/${workId}`);
}

export function getCertificatePath(code: string): string {
  return `/certificate/${code}`;
}

/** The photo behind a record, for whoever may read that record. */
export function getProofPhotoPath({
  company,
  proofId,
}: {
  company: string;
  proofId: string;
}): string {
  return `/api/proof-files/proof/${proofId}?${new URLSearchParams({ company })}`;
}
