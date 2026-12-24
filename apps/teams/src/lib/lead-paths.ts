import { type WorkState } from "@zoonk/core/teams/results/_utils/work-state";
import { getCompanyPath } from "./company-paths";

/** What whoever leads somebody sees of them. */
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

/** Who is where in a course, by name. */
export function getProgressPath({
  after,
  company,
  state,
  trainingId,
}: {
  after?: string;
  company: string;
  state?: WorkState;
  trainingId: string;
}): string {
  const query = new URLSearchParams({
    ...(state && { state }),
    ...(after && { after }),
  }).toString();

  return `${getTrainingPath(company, trainingId)}/people${query ? `?${query}` : ""}`;
}

/** A practice somebody picked to show to whoever leads them. */
export function getShownPath(company: string, shownId: string): string {
  return getCompanyPath(company, `/practice/to-me/${shownId}`);
}
