import { type BrandOpening } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type BrandOpeningPlace } from "../contract";

type Listed = Pick<BrandOpening, "applyUrl" | "place" | "slug" | "team" | "title">;

function isSameJob(one: Listed, other: Listed): boolean {
  return (
    normalizeString(one.title) === normalizeString(other.title) &&
    normalizeString(one.team ?? "") === normalizeString(other.team ?? "")
  );
}

/**
 * One list for each job, with the openings it has in different places. Two that don't say where they
 * differ are two jobs.
 */
export function groupByJob<Opening extends Listed>(openings: readonly Opening[]): Opening[][] {
  const jobs: Opening[][] = [];

  for (const opening of openings) {
    const job = jobs.find((group) =>
      group.every(
        (other) =>
          isSameJob(opening, other) &&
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

export function toPlaces(openings: readonly Listed[]): BrandOpeningPlace[] {
  return openings.map(({ applyUrl, place, slug }) => ({ applyUrl, place, slug }));
}
