import { type TeamsAssignment, type TeamsCompany, type TeamsTraining } from "@zoonk/db";
import { getClock, listGroups } from "../../requirements/clocks";
import { type Activity, type LawCard, isActivity } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { type LawReader, type Place, holdsIn, readAs } from "../../requirements/where";

export type PlacedCompany = Pick<TeamsCompany, "country" | "region">;

/** What a company keeps of a law it tracks, beside the card. */
export type TrackedLaw = Pick<TeamsTraining, "cardId" | "lawPlace" | "lawSchedule">;

export function toPlace({ country, region }: PlacedCompany): Place {
  return { country, ...(region && { region }) };
}

/** A place as one word, such as "US-CA", for an address and for a law tracked somewhere else. */
export function toPlaceCode({ country, region }: Place): string {
  return [country, region].filter(Boolean).join("-");
}

export function readPlaceCode(code: string): Place {
  const [country = "", region] = code.split("-");
  return { country, ...(region && { region }) };
}

export function listWork({ work }: Pick<TeamsCompany, "work">): Activity[] {
  return work.filter((one) => isActivity(one));
}

/**
 * Where a law is read, and by which of its schedules. Without a `training` nobody was asked which one is theirs. A
 * law of another place is read as it stands there.
 */
export function toReader(
  company: PlacedCompany,
  { card, training }: { card: LawCard; training: Omit<TrackedLaw, "cardId"> | null },
): LawReader {
  const place = training?.lawPlace ? readPlaceCode(training.lawPlace) : toPlace(company);
  return readAs(card, { place, ...(training && { schedule: training.lawSchedule }) });
}

/** How a law was read, as a record keeps it. */
export function toLawRead({ place, schedule }: LawReader): string {
  return [toPlaceCode(place), schedule].filter(Boolean).join(" ");
}

export function fromLawRead(read: string): LawReader {
  const [code = "", schedule = null] = read.split(" ");
  return { place: readPlaceCode(code), schedule };
}

export type ReadLaw = { card: LawCard; reader: LawReader };

/** The law a training is on, as the company reads it. Null for a course of its own. */
export function findLaw(
  company: PlacedCompany,
  training: TrackedLaw | null | undefined,
): ReadLaw | null {
  const card = training?.cardId ? findLawCard(training.cardId) : null;
  return card && training ? { card, reader: toReader(company, { card, training }) } : null;
}

/** Null too where the company isn't in any of the law's places, so nothing given by it before moves. */
export function findLawHeld(
  company: PlacedCompany,
  training: TrackedLaw | null | undefined,
): ReadLaw | null {
  const law = findLaw(company, training);
  const place = training?.lawPlace ? readPlaceCode(training.lawPlace) : toPlace(company);
  return law && holdsIn(law.card.places, place) !== "no" ? law : null;
}

/**
 * Of one person, in one law. `lawGroup` is what whoever gave it said they are. Without it they're one of the first
 * group, and leading a team is the only other thing we know of anybody.
 */
export function toPersonReader(
  { card, reader }: ReadLaw,
  { lawGroup, leads }: { lawGroup: string | null; leads: boolean },
): LawReader {
  const groups = listGroups(card, reader);
  const main = groups.find(({ id }) => id === lawGroup) ?? groups.find((group) => !group.leads);

  return {
    ...reader,
    groups: groups.filter((group) => group === main || (leads && group.leads)).map(({ id }) => id),
  };
}

/** The day a law's own year opens, for what was given as often as the law asks. Null: it counts from each person's day. */
export function findSeason(
  company: PlacedCompany,
  {
    assignment: { everyMonths, lawGroup },
    training,
  }: {
    assignment: Pick<TeamsAssignment, "everyMonths" | "lawGroup">;
    training: TrackedLaw | null | undefined;
  },
): string | null {
  const law = findLaw(company, training);
  const clock = law && getClock(law.card, toPersonReader(law, { lawGroup, leads: false }));

  return clock?.everyMonths === everyMonths ? clock.season : null;
}
