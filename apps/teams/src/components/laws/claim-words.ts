import { useEvery } from "@/components/required/use-rule-words";
import { readWords } from "@/lib/read-words";
import {
  type LawCard,
  type LawCondition,
  type LawGroup,
  type Said,
} from "@zoonk/core/requirements/requirement-contract";
import { type Place, holdsIn } from "@zoonk/core/requirements/where";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { MONTHS_PER_YEAR, addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useConditionWords } from "./law-words";

const MINUTES_PER_HOUR = 60;
const ANY_YEAR = 2025;

type Limit = Said<LawGroup["first"]>["limits"][number];
type Clause = { for?: LawCondition; kind: "notRead" | "says" | "silent"; when?: LawCard["name"] };
type Told = { condition: string; text: string };

/** What a claim tells, each line with whom it's about. One we didn't read says so, never that the law asks nothing. */
function useTold(card: LawCard, place: Place) {
  const t = useExtracted();
  const conditionOf = useConditionWords(place);

  return <One extends Clause>(
    clauses: readonly One[],
    say: (clause: Extract<One, { kind: "says" }>) => string,
    { areTogether = false }: { areTogether?: boolean } = {},
  ): Told[] => {
    const isByPlace = clauses.some(
      (clause) => clause.for?.places && holdsIn(clause.for.places, place) !== "yes",
    );

    const named = new Set(clauses.flatMap((clause) => clause.for?.schedules ?? []));

    // The last one is for whichever schedule the ones above it don't name.
    const schedules = named.size > 0 ? card.schedules?.filter(({ id }) => !named.has(id)) : [];

    const isSaid = (clause: One): clause is Extract<One, { kind: "says" }> =>
      clause.kind === "says";

    const toText = (clause: One) => {
      if (isSaid(clause)) {
        return say(clause);
      }

      return clause.kind === "silent"
        ? t({
            description: "What a law's text says of something, when we read all of it.",
            message: "The law doesn’t say.",
          })
        : t({
            description:
              "In place of what a law says of something, when we haven't read that part of it.",
            message: "We haven’t read this yet.",
          });
    };

    const isForAll = (clause: One) =>
      !clause.for && !clause.when && areTogether && clause.kind === "says";

    const toCondition = (clause: One) => {
      if (clause.for ?? clause.when) {
        return conditionOf(clause, card);
      }

      if (schedules?.length && !isForAll(clause)) {
        return conditionOf({ for: { schedules: schedules.map(({ id }) => id) } }, card);
      }

      return isByPlace && !isForAll(clause)
        ? t({
            description:
              "Over what a law asks in every place not named above it, such as after “Germany” and “Italy”.",
            message: "Everywhere else",
          })
        : "";
    };

    // Under a country's name, what holds in all of them would read as that country's.
    const orderOf = (clause: One) =>
      card.schedules?.findIndex(
        ({ id }) => clause.for?.schedules?.includes(id) ?? schedules?.some((own) => own.id === id),
      ) ?? 0;

    const inOrder = clauses.toSorted(
      (one, other) =>
        (isByPlace ? Number(isForAll(other)) - Number(isForAll(one)) : 0) ||
        (named.size > 0 ? orderOf(one) - orderOf(other) : 0),
    );

    return inOrder.map((clause) => ({ condition: toCondition(clause), text: toText(clause) }));
  };
}

function useLimit(): (limit: Limit) => string {
  const t = useExtracted();

  return (limit) => {
    if ("days" in limit) {
      return t({
        description: "Inside “Within … of being hired”.",
        message: "{count, plural, one {# day} other {# days}}",
        values: { count: limit.days },
      });
    }

    return "months" in limit
      ? t({
          description: "Inside “Within … of being hired”.",
          message: "{count, plural, one {# month} other {# months}}",
          values: { count: limit.months },
        })
      : t({
          description: "Inside “Within 30 days of being hired, or …”.",
          message: "{count, plural, one {# hour of work} other {# hours of work}}",
          values: { count: limit.hoursWorked },
        });
  };
}

function useFirst(): (clause: Said<LawGroup["first"]>) => string {
  const t = useExtracted();
  const limitOf = useLimit();

  return ({ countedFrom, limits: [first, second] }) => {
    const from = countedFrom === "firstDay" ? "firstDay" : "newRole";

    // Counted from anything else, the law's own words say it whole.
    if (!first || countedFrom === "event") {
      return "";
    }

    if ("days" in first && first.days === 0) {
      return t({
        description:
          "By when somebody takes a training a law asks for. firstDay: as they're hired. newRole: before the job, the machine or the task it's about.",
        message: "{from, select, firstDay {On being hired} other {Before starting that work}}",
        values: { from },
      });
    }

    return second
      ? t({
          description:
            "By when somebody takes a training a law asks for, with two limits: “Within 30 days of being hired, or 100 hours of work, whichever comes first”.",
          message:
            "{from, select, firstDay {Within {limit} of being hired, or {other}, whichever comes first} other {Within {limit} of starting that work, or {other}, whichever comes first}}",
          values: { from, limit: limitOf(first), other: limitOf(second) },
        })
      : t({
          description:
            "By when somebody takes a training a law asks for: “Within 6 months of being hired”.",
          message:
            "{from, select, firstDay {Within {limit} of being hired} other {Within {limit} of starting that work}}",
          values: { from, limit: limitOf(first) },
        });
  };
}

function useDuration(): (minutes: number) => string {
  const t = useExtracted();

  return (minutes) =>
    minutes % MINUTES_PER_HOUR === 0
      ? t({
          description: "How long a training a law asks for takes at least.",
          message: "{count, plural, one {# hour} other {# hours}}",
          values: { count: minutes / MINUTES_PER_HOUR },
        })
      : t({
          description: "How long a training a law asks for takes at least.",
          message: "{count, plural, one {# minute} other {# minutes}}",
          values: { count: minutes },
        });
}

function useLasts(): (clause: Said<LawGroup["lasts"]>) => string {
  const t = useExtracted();
  const durationOf = useDuration();

  return ({ minutes, mostPerDay, round }) => {
    if (minutes === "inWords") {
      return "";
    }

    if (minutes === "companySets") {
      return t({
        description: "How long a training a law asks for takes, where the law leaves it open.",
        message: "As long as you decide",
      });
    }

    const time = durationOf(minutes);

    if (round) {
      return t({
        description:
          "How long a training takes, for the first time (first) or for each time after it (again).",
        message:
          "{round, select, first {{time} the first time} other {{time} after the first time}}",
        values: { round, time },
      });
    }

    return mostPerDay
      ? t({
          description: "How long a training takes: “16 hours, up to 8 hours a day”.",
          message: "{time}, up to {most} a day",
          values: { most: durationOf(mostPerDay), time },
        })
      : time;
  };
}

/** The first and the last day of a law's own year. */
function useWindow(): (opens: string) => { first: string; last: string } {
  const locale = useAppLocale();
  const dayOf = (isoDate: string) => formatIsoDate({ isoDate, locale, today: isoDate });

  return (opens) => {
    const first = `${ANY_YEAR}-${opens}`;
    return { first: dayOf(first), last: dayOf(toIsoDay(addDays(new Date(first), -1))) };
  };
}

function useYears(): (years: number) => string {
  const t = useExtracted();
  return (years) => t("{count, plural, one {# year} other {# years}}", { count: years });
}

/** "2 years", or "6 months" when it isn't whole years. */
function useSpan(): (months: number) => string {
  const yearsOf = useYears();
  const limitOf = useLimit();

  return (months) =>
    months % MONTHS_PER_YEAR === 0 ? yearsOf(months / MONTHS_PER_YEAR) : limitOf({ months });
}

function useAgain(): (clause: Said<LawGroup["again"]>) => string {
  const t = useExtracted();
  const every = useEvery();
  const spanOf = useSpan();
  const windowOf = useWindow();

  return ({ months, monthsAtFirst, windowOpens }) => {
    if (months === "inWords") {
      return "";
    }

    if (months === "companySets") {
      return t({
        description: "How often a training comes around, where a law leaves it to the company.",
        message: "As often as you decide",
      });
    }

    if (windowOpens) {
      return t({
        description:
          "How often a training comes around, when a law's own twelve months start on one day for everybody: “every year, between July 1 and June 30”.",
        message: "{often}, between {first} and {last}",
        values: { often: every(months), ...windowOf(windowOpens) },
      });
    }

    return monthsAtFirst
      ? t({
          description:
            "How often a training comes around, when the second time is sooner: “every 3 years. The second one comes 2 years after the first”.",
          message: "{often}. The second one comes {first} after the first",
          values: { first: spanOf(monthsAtFirst), often: every(months) },
        })
      : every(months);
  };
}

function useKept(): (clause: Said<LawCard["proof"]["keepFor"]>) => string {
  const t = useExtracted();
  const yearsOf = useYears();

  return ({ after, days, years }) => {
    if (after === "event") {
      return "";
    }

    const time = [
      years > 0 && yearsOf(years),
      days && t("{count, plural, one {# day} other {# days}}", { count: days }),
    ]
      .filter(Boolean)
      .join(", ");

    return t({
      description:
        "How long a company keeps the record of a training: “2 years”, “1 year after they leave” or “2 years after it runs out”.",
      message:
        "{after, select, leaving {{time} after they leave} expiry {{time} after it runs out} other {{time}}}",
      values: { after, time },
    });
  };
}

/** Everything a card says, in words made from its own numbers, so a screen never tells another date than ours. */
export function useClaims(card: LawCard, place: Place) {
  const t = useExtracted();
  const locale = useAppLocale();
  const told = useTold(card, place);
  const firstOf = useFirst();
  const againOf = useAgain();
  const lastsOf = useLasts();
  const keptOf = useKept();
  const every = useEvery();
  const spanOf = useSpan();

  const withNote = (text: string, words?: LawCard["name"]) =>
    [text, words && readWords(words, locale)].filter(Boolean).join(". ");

  return {
    again: (clauses: LawGroup["again"]) =>
      told(clauses, (clause) => withNote(againOf(clause), clause.words)),
    first: (clauses: LawGroup["first"]) =>
      told(clauses, (clause) => withNote(firstOf(clause), clause.words)),
    holds: (clauses: LawGroup["holds"]) =>
      told(clauses, ({ months, monthsAtFirst, words }) =>
        withNote(
          monthsAtFirst
            ? t({
                description:
                  "Until when a certificate a law asks for is good, when the first one runs out sooner: “2 years, then 3 years each time”.",
                message: "{first}, then {time} each time",
                values: { first: spanOf(monthsAtFirst), time: spanOf(months) },
              })
            : t({
                description:
                  "Until when a certificate a law asks for is good. {often} is such as “every 3 years”.",
                message: "Renewed {often}",
                values: { often: every(months) },
              }),
          words,
        ),
      ),
    keepFor: (clauses: LawCard["proof"]["keepFor"]) =>
      told(clauses, (clause) => withNote(keptOf(clause), clause.words), { areTogether: true }),
    keeps: (clauses: LawCard["proof"]["keeps"]) =>
      told(clauses, ({ words }) => withNote("", words), { areTogether: true }).filter(
        ({ text }) => text !== "",
      ),
    lasts: (clauses: LawGroup["lasts"]) =>
      told(clauses, (clause) => withNote(lastsOf(clause), clause.words)),
    online: (clauses: LawCard["online"]) => told(clauses, ({ words }) => readWords(words, locale)),
    words: (clauses: LawCard["cost"] | LawGroup["starts"]) =>
      told<LawCard["cost"][number]>(clauses, ({ words }) => readWords(words, locale), {
        areTogether: true,
      }),
  };
}

export type ToldClaim = Told;
