import { LIBRARY_PICTURES } from "@zoonk/ai/tasks/drawn-lesson/library-pictures";
import { collectJsonStrings } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { listUnquotedAmounts, listUnquotedDigits } from "./_test-utils/quoted-numbers";
import { listGroups } from "./clocks";
import { getLawPicture } from "./law-pictures";
import { listLawViews } from "./law-views";
import { LEGAL_PROMISES } from "./legal-promises";
import { type LawCard, type LawCondition } from "./requirement-contract";
import { conditionSchema, lawWithoutCourseSchema, requirementSchema } from "./requirement-schema";
import { hasLessons, lawCards } from "./requirements";
import { listSources } from "./rules";

const requirements = lawCards.filter((card) => hasLessons(card));

/**
 * DGUV is the body of Germany's statutory accident insurers, whose safety rules bind companies, and Lisbon's district
 * public prosecutor keeps Portugal's laws up to date.
 */
const EUROPEAN_HOSTS = [
  "aepd.es",
  "agence-francaise-anticorruption.gouv.fr",
  "antidiskriminierungsstelle.gov.de",
  "code.travail.gouv.fr",
  "entreprendre.service-public.gouv.fr",
  "gazzettaufficiale.it",
  "pgdlisboa.pt",
  "statoregioni.it",
  "boe.es",
  "dguv.de",
  "act.gov.pt",
  "diariodarepublica.pt",
  "europa.eu",
  "gesetze-im-internet.de",
  "gov.pl",
  "hilfetelefon.de",
  "igualdad.gob.es",
  "incibe.es",
  "normattiva.it",
];

/**
 * CERT.br is the national team that answers internet security incidents in Brazil, Acas the UK's
 * public body that advises on work, and PCI's council writes the card payment standard.
 */
const OFFICIAL_HOSTS: Readonly<Record<string, readonly string[]>> = {
  BR: ["cert.br", "gov.br", "jus.br"],
  DE: EUROPEAN_HOSTS,
  ES: EUROPEAN_HOSTS,
  EU: EUROPEAN_HOSTS,
  FR: EUROPEAN_HOSTS,
  GB: ["acas.org.uk", "cqc.org.uk", "eur-lex.europa.eu", "gov.uk", "nhs.uk"],
  PT: EUROPEAN_HOSTS,
  US: ["gov", "pcisecuritystandards.org"],
};

type Words = Partial<Record<string, string>> & { en: string };

function isWords(value: unknown): value is Words {
  return typeof value === "object" && value !== null && "en" in value;
}

function collectWords(value: unknown): Words[] {
  if (isWords(value)) {
    return [value];
  }

  return typeof value === "object" && value !== null
    ? Object.values(value).flatMap((child) => collectWords(child))
    : [];
}

function isOfficial({ country, url }: { country: string; url: string }): boolean {
  const { hostname } = new URL(url);
  const hosts = OFFICIAL_HOSTS[country] ?? [];
  return hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

type Claim = readonly {
  for?: unknown;
  from?: unknown;
  kind: string;
  minutes?: unknown;
  months?: unknown;
  read?: readonly string[];
  when?: unknown;
  words?: unknown;
}[];

/** Everything a screen says of one law, by its place on the card. */
function listClaims(card: LawCard): [string, Claim][] {
  return [
    ["before", card.before],
    ["cost", card.cost],
    ["online", card.online],
    ["keeps", card.proof.keeps],
    ["keepFor", card.proof.keepFor],
    ...card.groups.flatMap(({ again, first, holds, id, lasts, starts }): [string, Claim][] => [
      [`${id}: again`, again],
      [`${id}: first`, first],
      [`${id}: holds`, holds],
      [`${id}: lasts`, lasts],
      [`${id}: starts`, starts],
    ]),
  ];
}

/** What every clause of a card is decided by, wherever it is. */
function listConditions(value: unknown): LawCondition[] {
  if (typeof value !== "object" || value === null) {
    return [];
  }

  const { data } = z.object({ for: conditionSchema }).safeParse(value);

  return [
    ...(data ? [data.for] : []),
    ...Object.values(value).flatMap((one) => listConditions(one)),
  ];
}

function getDuplicates(ids: readonly string[]): string[] {
  return ids.filter((id, index) => ids.indexOf(id) !== index);
}

describe("requirement cards", () => {
  it("has one card for each id", () => {
    expect(getDuplicates(lawCards.map(({ id }) => id))).toStrictEqual([]);
  });

  it.each(lawCards)("$id follows the format", (card) => {
    const schema = hasLessons(card) ? requirementSchema : lawWithoutCourseSchema;

    expect(schema.safeParse(card).error).toBeUndefined();
  });

  it.each(requirements)("$id has a lesson for every line a lesson must cover", (card) => {
    const covered = new Set(card.lessons.flatMap(({ covers }) => covers));
    const known = new Set(card.asks.map(({ id }) => id));
    const inPerson = card.asks.filter(({ by }) => by === "person").map(({ id }) => id);

    expect(getDuplicates(card.asks.map(({ id }) => id))).toStrictEqual([]);
    expect(card.asks.filter(({ by, id }) => by === "lesson" && !covered.has(id))).toStrictEqual([]);
    expect([...covered].filter((id) => !known.has(id))).toStrictEqual([]);
    expect(inPerson.filter((id) => covered.has(id))).toStrictEqual([]);
  });

  it.each(requirements)(
    "$id has a picture of its own for each lesson, which the library offers",
    (card) => {
      const pictures = card.lessons.map(({ picture }) => picture);

      // The cover's stands over them, and the last questions' after them.
      expect(getDuplicates([...pictures, getLawPicture(card), "exam paper"])).toStrictEqual([]);
      expect(pictures.filter((name) => !LIBRARY_PICTURES.has(name))).toStrictEqual([]);
    },
  );

  it.each(lawCards)("$id says every word in English and the place’s languages", (card) => {
    const languages = new Set(["en", ...card.languages]);
    const words = collectWords(card);

    const incomplete = words.filter(
      (texts) => new Set(Object.keys(texts)).symmetricDifference(languages).size > 0,
    );

    expect(incomplete).toStrictEqual([]);
  });

  it.each(lawCards)("$id stands on official pages it names", (card) => {
    const country = card.places[0]?.country ?? "";
    const silent = listClaims(card).flatMap(([, claim]) => claim.flatMap(({ read = [] }) => read));
    const cited = new Set([...listSources(card).map(({ text }) => text), ...silent]);

    expect(card.texts.filter(({ url }) => !isOfficial({ country, url }))).toStrictEqual([]);
    expect(cited).toStrictEqual(new Set(card.texts.map(({ id }) => id)));
  });

  it.each(lawCards)("$id has an answer for everybody in each thing it says", (card) => {
    // One that says a condition on every line, such as each of four grades of risk, names everybody between them.
    const open = listClaims(card).filter(
      ([, claim]) =>
        claim.at(-1)?.for !== undefined || (claim.at(-1)?.when && claim.some(({ when }) => !when)),
    );

    expect(open.map(([name]) => name)).toStrictEqual([]);
  });

  it.each(lawCards)("$id says in words what it has no number for", (card) => {
    const wordless = listClaims(card).filter(([, claim]) =>
      claim.some(
        ({ minutes, months, words }) => (minutes === "inWords" || months === "inWords") && !words,
      ),
    );

    expect(wordless.map(([name]) => name)).toStrictEqual([]);
  });

  it.each(lawCards)("$id is silent only about a text it names", (card) => {
    const known = new Set(card.texts.map(({ id }) => id));

    const read = listClaims(card).flatMap(([, claim]) =>
      claim.flatMap((clause) => clause.read ?? []),
    );

    expect(read.filter((id) => !known.has(id))).toStrictEqual([]);
  });

  it.each(lawCards)("$id names only its own groups and schedules", (card) => {
    const known = new Set(card.groups.map(({ id }) => id));

    const own = new Set(card.schedules?.map(({ id }) => id));
    const conditions = listConditions(card);

    const strange = conditions.flatMap(({ groups = [], schedules = [] }) => [
      ...groups.filter((id) => !known.has(id)),
      ...schedules.filter((id) => !own.has(id)),
    ]);

    expect(getDuplicates(card.groups.map(({ id }) => id))).toStrictEqual([]);
    expect(strange).toStrictEqual([]);
  });

  it("never calls two groups of one law the same, since each has its own dates", () => {
    const twice = lawCards.filter(
      ({ groups }) => new Set(groups.map(({ who }) => who.en)).size < groups.length,
    );

    expect(twice.map(({ id }) => id)).toStrictEqual([]);
  });

  it.each(lawCards)("$id has the text’s own words behind every claim", (card) => {
    const wordsOf = new Map(card.texts.map(({ articles = {}, id }) => [id, articles]));

    const without = listSources(card)
      .filter(({ article, text }) => !wordsOf.get(text)?.[article])
      .map(({ article, text }) => `${text}: ${article}`);

    expect([...new Set(without)]).toStrictEqual([]);
  });

  it.each(lawCards)("$id has people it names in each of its places", (card) => {
    const empty = card.places.filter(
      ({ city: _city, ...place }) =>
        place.country !== "EU" && listGroups(card, { place }).length === 0,
    );

    expect(empty).toStrictEqual([]);
  });

  it.each(lawCards)("$id asks nothing in a place whose own law isn’t behind it", (card) => {
    const borrowed = listLawViews(card).flatMap(({ askIds, places, rules }) => {
      const isElsewhere = ({ from }: { from: readonly { text: string }[] }) =>
        !from.some(({ text }) => rules.texts.includes(text));

      const asks = card.asks.filter((ask) => askIds.includes(ask.id) && isElsewhere(ask));
      const here = new Set(rules.groups.map(({ id }) => id));
      const groups = card.groups.filter((group) => here.has(group.id) && isElsewhere(group));
      return [...asks, ...groups].map(({ id }) => ({ id, places }));
    });

    expect(borrowed).toStrictEqual([]);
  });

  it.each(lawCards)("$id counts from an event only in the law’s own words", ({ groups, proof }) => {
    const first = groups.flatMap((group) => group.first);

    const madeUp = [
      ...first.filter(
        (clause) =>
          clause.kind === "says" &&
          clause.countedFrom === "event" &&
          (!clause.words || clause.limits.length > 0),
      ),
      ...proof.keepFor.filter(
        (clause) => clause.kind === "says" && clause.after === "event" && !clause.words,
      ),
    ];

    expect(madeUp).toStrictEqual([]);
  });

  it.each(lawCards)("$id says no number that the words it cites don’t have", (card) => {
    expect(listUnquotedAmounts(card)).toStrictEqual([]);
    expect(listUnquotedDigits(card)).toStrictEqual([]);
  });

  it("refuses 28 months behind a quote that never says them", () => {
    const card = lawCards.find(({ id }) => id === "us-health-violence-california");
    const responders = card?.groups.find(({ id }) => id === "responders");

    const wrong = card &&
      responders && {
        ...card,
        groups: [
          { ...responders, again: [{ from: responders.from, kind: "says" as const, months: 28 }] },
        ],
      };

    expect(wrong && listUnquotedAmounts(wrong)).toStrictEqual(["responders again: 28 months"]);
  });

  it.each(lawCards)("$id asks who signs when somebody has to sign its certificate", (card) => {
    const isSigned = card.proof.keeps.some(
      (clause) => clause.kind === "says" && clause.fields.includes("technicalLeadSignature"),
    );

    expect(card.needs.some(({ id }) => id === "technicalLead")).toBe(isSigned);
  });

  it.each(lawCards)("$id never promises that the law is met", (card) => {
    const promises = collectJsonStrings(collectWords(card)).filter((text) =>
      LEGAL_PROMISES.some((promise) => promise.test(text)),
    );

    expect(promises).toStrictEqual([]);
  });
});
