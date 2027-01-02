import "server-only";
import {
  type LawCard,
  type LawCondition,
  type Requirement,
  type RequirementPlace,
} from "../../../requirements/requirement-contract";
import { findRequirement } from "../../../requirements/requirements";
import { getLawKey, readWords } from "./law-lessons";

type Words = Requirement["name"];
type Said = { for?: LawCondition; when?: Words };
type Source = Requirement["asks"][number]["from"][number];
type InLanguage = { card: Requirement; language: string };

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

/** As a model reads it: "US-NY" is a state it knows, beside its country's name. */
function namePlace({ city, country, except, region }: RequirementPlace): string {
  const name = country === "EU" ? "every country of the European Union" : countryNames.of(country);
  const inside = [city, region && `${country}-${region}`, name].filter(Boolean).join(", ");
  return except ? `${inside} but ${except.map((one) => countryNames.of(one)).join(", ")}` : inside;
}

function nameAll(places: readonly RequirementPlace[]): string {
  return places.map((place) => namePlace(place)).join("; ");
}

function pickWords(
  ids: readonly string[],
  of: readonly { id: string; words: Words }[],
): readonly Words[] {
  return ids.flatMap((id) => of.find((one) => one.id === id)?.words ?? []);
}

/** Whom a clause is about, when it isn't everybody the law is for. */
function sayCondition({ for: condition, when }: Said, { card, language }: InLanguage): string {
  const { groups = [], places = [], schedules = [] } = condition ?? {};

  const only = [
    ...pickWords(
      groups,
      card.groups.map(({ id, who }) => ({ id, words: who })),
    ),
    ...pickWords(schedules, card.schedules ?? []),
    ...(when ? [when] : []),
  ].map((words) => readWords(words, language));

  const all = [...only, ...(places.length > 0 ? [nameAll(places)] : [])];
  return all.length > 0 ? ` (only: ${all.join("; ")})` : "";
}

/** What a claim says in numbers, which its own words may leave out. */
function sayAmounts(clause: object): string[] {
  const read = (key: string): unknown => Reflect.get(clause, key);

  const counted = (key: string, unit: string) =>
    typeof read(key) === "number" ? [`${String(read(key))} ${unit}`] : [];

  const [fields, limits] = [read("fields"), read("limits")];

  return [
    ...counted("months", "months"),
    ...counted("monthsAtFirst", "months the first time"),
    ...counted("minutes", "minutes"),
    ...counted("years", "years"),
    ...counted("days", "days"),
    ...(Array.isArray(fields) && fields.length > 0 ? [fields.join(", ")] : []),
    ...(Array.isArray(limits)
      ? limits.flatMap((limit: object) =>
          Object.entries(limit).map(
            ([unit, count]) =>
              `within ${String(count)} ${unit === "hoursWorked" ? "hours of work" : unit}`,
          ),
        )
      : []),
  ];
}

type Claim = readonly (Said & { kind: "notRead" | "says" | "silent"; words?: Words })[];

/** Only what the law says: what it's silent on, or we haven't read, is never told to whoever writes. */
function sayClaim(title: string, claim: Claim, of: InLanguage): string[] {
  const said = claim.flatMap((clause) => {
    const parts = [
      ...sayAmounts(clause),
      ...(clause.words ? [readWords(clause.words, of.language)] : []),
    ];

    return clause.kind === "says" && parts.length > 0
      ? [`${parts.join(", ")}${sayCondition(clause, of)}`]
      : [];
  });

  return said.length > 0 ? [`- ${title}: ${said.join(" / ")}`] : [];
}

function describeTraining(of: InLanguage): string[] {
  const { card, language } = of;

  return [
    `- Whom it's for: ${readWords(card.who.words, language)}`,
    ...card.groups.flatMap((group) => {
      const who = readWords(group.who, language);

      return [
        `- One of its groups: ${who}`,
        ...sayClaim(`How long it takes (${who})`, group.lasts, of),
        ...sayClaim(`By when (${who})`, group.first, of),
        ...sayClaim(`How often again (${who})`, group.again, of),
      ];
    }),
    ...sayClaim("What a record of it has", card.proof.keeps, of),
    ...sayClaim("How long a record is kept", card.proof.keepFor, of),
  ];
}

type LawLesson = Requirement["lessons"][number];

const BY_OTHERS = {
  company: "What the law wants of the company: ",
  lesson: "",
  person: "What somebody shows them in person, apart from this lesson: ",
} as const;

function listLines({ covers }: LawLesson, of: InLanguage): string[] {
  return covers.flatMap((id) => {
    const ask = of.card.asks.find((one) => one.id === id);

    if (!ask) {
      return [];
    }

    const words = readWords(ask.words, of.language);
    return [`- ${BY_OTHERS[ask.by]}${words}${sayCondition(ask, of)}`];
  });
}

/** Each article once, whole as the card quotes it, with the texts the lesson itself stands on first. */
function listPages({ covers, from = [] }: LawLesson, { card }: InLanguage): string {
  const asked = card.asks.flatMap((ask) => (covers.includes(ask.id) ? ask.from : []));
  const sources = new Map([...from, ...asked].map((one) => [`${one.text} ${one.article}`, one]));
  const texts = [...new Set([...sources.values()].map(({ text }) => text))];

  return [...sources.values()]
    .flatMap((source: Source) => {
      const text: LawCard["texts"][number] | undefined = card.texts.find(
        ({ id }) => id === source.text,
      );

      const words = text?.articles?.[source.article];
      const ref = `S${texts.indexOf(source.text) + 1}:${source.article}`;

      return text && words
        ? [`<page ref="${ref}" of="${text.name}, ${source.article}">\n${words}\n</page>`]
        : [];
    })
    .join("\n");
}

const RULES = "It has to say each of these, with its number, its condition and its exception:";

const AROUND =
  "About the training itself, to get right wherever it comes up and never to teach for its own sake:";

/** In place of a company's name: nobody's rules stand in for the law's, and no lesson vouches for a company. */
function describeReaders({ card }: InLanguage): string {
  const about =
    card.basis === "law"
      ? "what the law says"
      : "what the official texts say, and no law orders every company to teach it";

  return [
    `any employer in ${nameAll(card.places)}`,
    `The lesson is about ${about}. It's for everybody who works there, so it names no company and never says or hints that a company meets the law`,
    "What each company decided of its own, such as whom to tell there, isn't known here and may not be written anywhere: where it matters the lesson says to ask at their company, and it never makes one up or sends anybody to a page for it",
  ].join(". ");
}

export type LawLessonBrief = {
  /** What the lesson has to say. Empty for the questions about all of it, which are planned from the lessons. */
  brief: string | null;
  /** The official words it stands on. */
  sources: string | null;
  team: string;
};

/** What the writer of one of our own lessons on a law knows, all of it from the law's card. Null for any other lesson. */
export function readLawLessonBrief({
  identityKey,
  language,
}: {
  identityKey: string;
  language: string;
}): LawLessonBrief | null {
  const found = /^teams-law:(?<cardId>[a-z\d-]+):(?<place>\d+|check)$/u.exec(identityKey)?.groups;
  const card = found?.cardId ? findRequirement(found.cardId) : null;

  if (!card || !identityKey.startsWith(getLawKey(card))) {
    return null;
  }

  const of = { card, language };
  const team = describeReaders(of);
  const lesson = card.lessons[Number(found?.place) - 1];

  return lesson
    ? {
        brief: [RULES, ...listLines(lesson, of), "", AROUND, ...describeTraining(of)].join("\n"),
        sources: listPages(lesson, of) || null,
        team,
      }
    : { brief: null, sources: null, team };
}
