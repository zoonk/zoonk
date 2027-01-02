import { useEvery } from "@/components/required/use-rule-words";
import { readWords } from "@/lib/read-words";
import {
  type LawCard,
  type LawGroup,
  type Said,
} from "@zoonk/core/requirements/requirement-contract";
import { type Place } from "@zoonk/core/requirements/where";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { MONTHS_PER_YEAR, addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted, useFormatter } from "next-intl";
import { useTold } from "./use-told";

const MINUTES_PER_HOUR = 60;
const ANY_YEAR = 2025;

type Limit = Said<LawGroup["first"]>["limits"][number];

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

/** Its first sentence, without the period: what follows only explains it, and is on the law's own page. */
function toFirstSentence(text: string, locale: string): string {
  const [first] = new Intl.Segmenter(locale, { granularity: "sentence" }).segment(text);
  return (first?.segment ?? text).trim().replace(/[.。]$/u, "");
}

function pickSaid<Claim extends readonly { kind: string }[]>(claim: Claim): Said<Claim>[] {
  return claim.filter((clause): clause is Said<Claim> => clause.kind === "says");
}

/**
 * Each fact of a law in a few words, beside a training. Undefined where the law doesn't say, or we didn't read it.
 * A number is said alone, and only a claim with none says its own first sentence.
 */
export function useShortClaims() {
  const t = useExtracted();
  const format = useFormatter();
  const locale = useAppLocale();
  const firstOf = useFirst();
  const againOf = useAgain();
  const keptOf = useKept();

  const toShort = (counted: string, words?: LawCard["name"]): string | undefined =>
    counted || (words && toFirstSentence(readWords(words, locale), locale));

  return {
    /** Each of a law's schedules has its own, and until a company says which is theirs it may be any. */
    again: (claim: LawGroup["again"]) => {
      const [first, ...others] = pickSaid(claim);
      const bySchedule = others.filter((clause) => clause.for?.schedules ?? first?.for?.schedules);

      const often = [first, ...bySchedule].flatMap(
        (clause) => (clause && toShort(againOf(clause), clause.words)) ?? [],
      );

      return often.length > 0 ? format.list(new Set(often), { type: "disjunction" }) : undefined;
    },
    first: (claim: LawGroup["first"]) => {
      const [clause] = pickSaid(claim);
      return clause && toShort(firstOf(clause), clause.words);
    },
    /** The longest covers the others. */
    keep: (claim: LawCard["proof"]["keepFor"]) => {
      const [clause] = pickSaid(claim).toSorted((a, b) => b.years - a.years);
      const time = clause && (clause.years > 0 || clause.days) ? keptOf(clause) : "";

      return time
        ? t({
            description:
              "For how long a law wants the record of a training kept, in a few words. {time} is such as “6 years” or “1 year after they leave”.",
            message: "Keep the record {time}",
            values: { time },
          })
        : clause && toShort("", clause.words);
    },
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
