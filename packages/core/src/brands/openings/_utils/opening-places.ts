import { isDeepStrictEqual } from "node:util";
import { type BrandOpening } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type BrandOpeningPlace } from "../contract";
import { toOwnSections } from "./line-rows";

type Placed = Pick<BrandOpening, "applyUrl" | "place" | "slug">;

type Listed = BrandOpening & { lines: Parameters<typeof toOwnSections>[0]["lines"] };

/** All a job asks and gives but where, and the paragraphs, which name the place in passing. */
function toTerms({ language, lines, ...opening }: Listed) {
  const { closesOn, employment, pay, payCurrency, payMax, payMin, payPeriod, workMode } = opening;
  const { about, company, ...sections } = toOwnSections({ language, lines });

  return {
    listed: {
      facts: { closesOn, employment, pay, payCurrency, payMax, payMin, payPeriod, workMode },
      sections,
      team: normalizeString(opening.team ?? ""),
      title: normalizeString(opening.title),
    },
    paragraphs: [...about, ...company],
    place: normalizeString(opening.place ?? ""),
  };
}

/** A paragraph names its place whole or by a part, such as the city. A state's code is also a word. */
const MIN_PART_LENGTH = 3;

function withoutPlace({ place, text }: { place: string; text: string }): string {
  const parts = place.split(/[^\p{L}\p{N}\s]+/u).map((part) => part.trim());

  return [place, ...parts.filter(({ length }) => length >= MIN_PART_LENGTH)].reduce(
    (left, name) => left.replaceAll(name, ""),
    normalizeString(text),
  );
}

type Terms = ReturnType<typeof toTerms>;

/** Whether two openings are one job in two places, which each paragraph may name its own of. */
function isSameJob(one: Terms, other: Terms): boolean {
  return (
    one.place !== "" &&
    other.place !== "" &&
    one.place !== other.place &&
    isDeepStrictEqual(one.listed, other.listed) &&
    one.paragraphs.length === other.paragraphs.length &&
    one.paragraphs.every((text, index) => {
      const otherText = other.paragraphs[index] ?? "";

      return (
        text === otherText ||
        withoutPlace({ place: one.place, text }) ===
          withoutPlace({ place: other.place, text: otherText })
      );
    })
  );
}

/**
 * One list for each job, with the openings it has in different places. They share one page, so any
 * difference but each one's own place makes them two jobs, and so does not saying where each one is.
 */
export function groupByJob<Opening extends Listed>(openings: readonly Opening[]): Opening[][] {
  const jobs: { opening: Opening; terms: Terms }[][] = [];

  for (const opening of openings) {
    const terms = toTerms(opening);
    const job = jobs.find((group) => group.every((other) => isSameJob(terms, other.terms)));

    if (job) {
      job.push({ opening, terms });
    } else {
      jobs.push([{ opening, terms }]);
    }
  }

  return jobs.map((job) => job.map(({ opening }) => opening));
}

export function toPlaces(openings: readonly Placed[]): BrandOpeningPlace[] {
  return openings.map(({ applyUrl, place, slug }) => ({ applyUrl, place, slug }));
}
