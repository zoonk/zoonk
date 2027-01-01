import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { getCompanyPath } from "./company-paths";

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

const TRAINING_PARAM = "training";

/** `place` counts from 1, and is the same in every language the course is in. */
export function getLawLessonPath({
  cardId,
  company,
  place,
  trainingId,
}: {
  cardId: string;
  company: string;
  place: number;
  trainingId?: string;
}): string {
  const path = `${getReadyLawPath(company, cardId)}/lessons/${place}`;
  return trainingId ? `${path}?${TRAINING_PARAM}=${trainingId}` : path;
}

/**
 * Where a lesson somebody tried leads back to: its course on the company's list, whose page is the one they have of it,
 * or its law while it's on none. Whoever leads a team or writes courses has no page for a law.
 */
export function getLawLessonExit(
  { cardId, company }: { cardId: string; company: string },
  query: Record<string, string[] | string | undefined>,
): string {
  const { success, data } = uuidSchema().safeParse(query[TRAINING_PARAM]);
  return success ? getCompanyPath(company, `/courses/${data}`) : getReadyLawPath(company, cardId);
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
