import { type TeamsCompany, type TeamsTraining } from "@zoonk/db";
import { type Clock, findRoundEnd, getClock, listGroups } from "../../requirements/clocks";
import {
  type Activity,
  type LawCard,
  type LawGroup,
  isActivity,
} from "../../requirements/requirement-contract";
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

export type LawRound = Pick<Clock, "everyMonths" | "monthsAtFirst" | "season">;

export type ReadLaw = { card: LawCard; reader: LawReader };

/** The law a training is on, as the company reads it. Null for a course of its own. */
export function findLaw(
  company: PlacedCompany,
  training: TrackedLaw | null | undefined,
): ReadLaw | null {
  const card = training?.cardId ? findLawCard(training.cardId) : null;
  return card && training ? { card, reader: toReader(company, { card, training }) } : null;
}

/** As it is today, for what comes next. Null too where the company isn't in any of the law's places. */
function findLawHeld(
  company: PlacedCompany,
  training: TrackedLaw | null | undefined,
): ReadLaw | null {
  const law = findLaw(company, training);
  const place = training?.lawPlace ? readPlaceCode(training.lawPlace) : toPlace(company);
  return law && holdsIn(law.card.places, place) !== "no" ? law : null;
}

/** `said` is what the company said of them that a law asks about, such as being under 18. */
type InLaw = { lawGroup: string | null; said: readonly string[] };

/**
 * Of one person, in one law. `lawGroup` is what whoever gave it said they are. Without it they're one of the first
 * group, beside any the company said they are. Leading a team is the only other thing we know of
 * anybody.
 */
export function toPersonReader(
  { card, reader }: ReadLaw,
  { lawGroup, leads, said }: InLaw & { leads: boolean },
): LawReader {
  const groups = listGroups(card, reader);
  const listed = groups.filter(({ question }) => !question);
  const first = listed.find((group) => !group.leads);
  const given = listed.find(({ id }) => id === lawGroup) ?? first;
  const isAsked = ({ id, question }: LawGroup) => question !== undefined && said.includes(id);

  return {
    ...reader,
    groups: groups
      .filter(
        (group) => group === given || (leads && group.leads) || (given === first && isAsked(group)),
      )
      .map(({ id }) => id),
  };
}

/** What a law says today of when somebody takes it again. Nothing, where the company isn't in any of its places. */
export function readLawRound(
  company: PlacedCompany,
  { lawGroup, said, training }: InLaw & { training: TrackedLaw | null | undefined },
): LawRound {
  const law = findLawHeld(company, training);

  return law
    ? getClock(law.card, toPersonReader(law, { lawGroup, leads: false, said }))
    : { everyMonths: null, monthsAtFirst: null, season: null };
}

/** The day something taken on `doneOn` is good until, by the law alone. */
export function findLawEnd(
  { everyMonths, monthsAtFirst, season }: LawRound,
  { doneOn, isFirst }: { doneOn: Date; isFirst: boolean },
): Date | null {
  const atFirst = isFirst ? monthsAtFirst : null;
  const months = atFirst ?? everyMonths;
  return months ? findRoundEnd(doneOn, { months, season: atFirst ? null : season }) : null;
}

/** The day the company's own round ends: with the law's own year, where it's as often as the law asks. */
export function findOwnEnd(
  { everyMonths, law }: { everyMonths: number | null; law: LawRound | null },
  doneOn: Date,
): Date | null {
  const season = law?.everyMonths === everyMonths ? law.season : null;
  return everyMonths ? findRoundEnd(doneOn, { months: everyMonths, season }) : null;
}
