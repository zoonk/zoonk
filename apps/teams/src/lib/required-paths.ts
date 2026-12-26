import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getCompanyPath } from "./company-paths";
import { getDraftPath } from "./training-paths";

/** The list of old records whoever adds its people comes back to. */
export const PAST_PARAM = "past";

export function getRequiredPath(company: string, path = ""): string {
  return getCompanyPath(company, `/required${path}`);
}

export function getRequirementPath(company: string, trainingId: string, path = ""): string {
  return getRequiredPath(company, `/${trainingId}${path}`);
}

/** The class to record. Whoever has the training by that day comes ticked. */
export function getClassPath({
  by,
  company,
  trainingId,
}: {
  by: Date | null;
  company: string;
  trainingId: string;
}): string {
  return getRequirementPath(company, trainingId, `/taught${by ? `?by=${toIsoDay(by)}` : ""}`);
}

const PLACE_PARAM = "place";

/** `place`: a law seen for somewhere else than where the company is, such as "US-CA". */
function withPlace(path: string, place?: string | null): string {
  return place ? `${path}?${PLACE_PARAM}=${place}` : path;
}

export function getLawsPath(company: string, place?: string | null): string {
  return withPlace(getRequiredPath(company, "/laws"), place);
}

export function getReadyLawPath(company: string, cardId: string, place?: string | null): string {
  return withPlace(getRequiredPath(company, `/law/${cardId}`), place);
}

export function readPlaceParam(
  query: Record<string, string[] | string | undefined>,
): string | undefined {
  const place = query[PLACE_PARAM];
  return typeof place === "string" ? place : undefined;
}

/** One of ours on a law: where it's kept once it's on the company's list, and until then where it's put there. */
export function getLawCoursePath(
  company: string,
  { cardId, trainingId }: { cardId: string; trainingId: string | null },
): string {
  return trainingId ? getDraftPath({ company, trainingId }) : getReadyLawPath(company, cardId);
}

const FROM_PARAM = "from";
const FROM_PLACES = ["laws", "required"] as const;

export type FromPlace = (typeof FROM_PLACES)[number];

/** So the way back leads to the list a law was opened from. */
export function withFrom(path: string, from: FromPlace): string {
  return `${path}${path.includes("?") ? "&" : "?"}${FROM_PARAM}=${from}`;
}

export function readFrom(
  query: Record<string, string[] | string | undefined>,
): FromPlace | undefined {
  return FROM_PLACES.find((place) => place === query[FROM_PARAM]);
}

const PICKED_PARAM = "picked";

/**
 * Goes after a company's address. Somebody picked it for its subject, so the page goes on to the one for where
 * their company is.
 */
export function getPickedLawPath(cardId: string): string {
  return `/required/law/${cardId}?${PICKED_PARAM}=1`;
}

export function isPickedLaw(query: Record<string, string[] | string | undefined>): boolean {
  return query[PICKED_PARAM] !== undefined;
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

/** Where a law's page has the press that writes the company's words in another language. */
export const OTHER_LANGUAGES_ID = "other-languages";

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
