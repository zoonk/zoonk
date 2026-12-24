import { type WorkState } from "@zoonk/core/teams/results/_utils/work-state";
import { getCompanyPath } from "./company-paths";

export function getPersonPath(company: string, personId: string): string {
  return getCompanyPath(company, `/people/${personId}`);
}

export function getGroupPath(company: string, groupId: string): string {
  return getCompanyPath(company, `/people/teams/${groupId}`);
}

/** How a course goes, which isn't where somebody takes it. */
export function getTrainingPath(company: string, trainingId: string): string {
  return getCompanyPath(company, `/courses/${trainingId}`);
}

export function getProgressPath({
  about,
  after,
  company,
  state,
  trainingId,
}: {
  about?: "news";
  after?: string;
  company: string;
  state?: WorkState;
  trainingId: string;
}): string {
  const query = new URLSearchParams({
    ...(about && { about }),
    ...(state && { state }),
    ...(after && { after }),
  }).toString();

  return `${getTrainingPath(company, trainingId)}/people${query ? `?${query}` : ""}`;
}

export const SHOWN_FROM_PARAM = "from";
export type ShownFrom = "person" | "team";

export function getShownPath({
  company,
  from,
  shownId,
}: {
  company: string;
  from?: ShownFrom;
  shownId: string;
}): string {
  const path = getCompanyPath(company, `/practice/to-me/${shownId}`);
  return from ? `${path}?${SHOWN_FROM_PARAM}=${from}` : path;
}
