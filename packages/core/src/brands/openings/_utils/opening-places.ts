import { isDeepStrictEqual } from "node:util";
import { type BrandOpening } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type BrandOpeningPlace } from "../contract";
import { toOwnSections } from "./line-rows";

type Placed = Pick<BrandOpening, "applyUrl" | "place" | "slug">;

type Listed = BrandOpening & { lines: Parameters<typeof toOwnSections>[0]["lines"] };

/** All a job asks and gives but where. Its paragraphs are left out, since they name the place in passing. */
function toTerms({ language, lines, ...opening }: Listed) {
  const { closesOn, employment, pay, payCurrency, payMax, payMin, payPeriod, workMode } = opening;

  const { about: _about, company: _company, ...sections } = toOwnSections({ language, lines });

  return {
    facts: { closesOn, employment, pay, payCurrency, payMax, payMin, payPeriod, workMode },
    sections,
    team: normalizeString(opening.team ?? ""),
    title: normalizeString(opening.title),
  };
}

/**
 * One list for each job, with the openings it has in different places. They share one page, so any
 * other difference makes them two jobs, and so does not saying where each one is.
 */
export function groupByJob<Opening extends Listed>(openings: readonly Opening[]): Opening[][] {
  const terms = new Map(openings.map((opening) => [opening, toTerms(opening)]));
  const jobs: Opening[][] = [];

  for (const opening of openings) {
    const job = jobs.find((group) =>
      group.every(
        (other) =>
          isDeepStrictEqual(terms.get(opening), terms.get(other)) &&
          opening.place !== null &&
          other.place !== null &&
          normalizeString(opening.place) !== normalizeString(other.place),
      ),
    );

    if (job) {
      job.push(opening);
    } else {
      jobs.push([opening]);
    }
  }

  return jobs;
}

export function toPlaces(openings: readonly Placed[]): BrandOpeningPlace[] {
  return openings.map(({ applyUrl, place, slug }) => ({ applyUrl, place, slug }));
}
