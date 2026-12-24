import { getCompanyPath } from "./company-paths";

export function getRequiredPath(company: string, path = ""): string {
  return getCompanyPath(company, `/required${path}`);
}

export function getRequirementPath(company: string, trainingId: string, path = ""): string {
  return getRequiredPath(company, `/${trainingId}${path}`);
}

export function getReadyLawPath(company: string, cardId: string): string {
  return getRequiredPath(company, `/law/${cardId}`);
}

/** `place` counts from 1, and is the same in every language the course is in. */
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

export function getFinishPath(company: string, workId: string): string {
  return getCompanyPath(company, `/finish/${workId}`);
}

export function getCertificatePath(code: string): string {
  return `/certificate/${code}`;
}

export function getProofPhotoPath({
  company,
  proofId,
}: {
  company: string;
  proofId: string;
}): string {
  return `/api/proof-files/proof/${proofId}?${new URLSearchParams({ company })}`;
}
