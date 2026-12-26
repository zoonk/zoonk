import { collectJsonStrings } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import {
  listUnquotedAmounts,
  listUnquotedCounts,
  listUnquotedDigits,
} from "./_test-utils/quoted-numbers";
import { type RequirementFacts, decideReach } from "./applies-to";
import { getClock, listGroups } from "./clocks";
import { LEGAL_PROMISES } from "./legal-promises";
import { COMPANY_FACTS, type LawCard, isWorkplaceFact } from "./requirement-contract";
import { lawWithoutCourseSchema, requirementSchema } from "./requirement-schema";
import { findLawCard, findRequirement, hasLessons, lawCards } from "./requirements";
import { listRules, listSources } from "./rules";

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
  GB: ["acas.org.uk", "gov.uk", "nhs.uk"],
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

/** Places whose texts still wait for their own words. Each lane takes its own out, and the last one this list. */
const WITHOUT_WORDS_YET = new Set(["BR", "GB"]);
const quoted = lawCards.filter(({ places }) => !WITHOUT_WORDS_YET.has(places[0]?.country ?? ""));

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
    const open = listClaims(card).filter(([, claim]) => claim.at(-1)?.for !== undefined);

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

  it.each(lawCards)("$id names only its own groups", (card) => {
    const known = new Set(card.groups.map(({ id }) => id));

    const named = [...card.asks, ...(card.orderedFor ?? [])].flatMap(
      (clause) => clause.for?.groups ?? [],
    );

    expect(getDuplicates(card.groups.map(({ id }) => id))).toStrictEqual([]);
    expect(named.filter((id) => !known.has(id))).toStrictEqual([]);
  });

  it("never calls two groups of one law the same, since each has its own dates", () => {
    const twice = lawCards.filter(
      ({ groups }) => new Set(groups.map(({ who }) => who.en)).size < groups.length,
    );

    expect(twice.map(({ id }) => id)).toStrictEqual([]);
  });

  it.each(quoted)("$id has the text’s own words behind every claim", (card) => {
    const wordsOf = new Map(card.texts.map(({ articles = {}, id }) => [id, articles]));

    const without = listSources(card)
      .filter(({ article, text }) => !wordsOf.get(text)?.[article])
      .map(({ article, text }) => `${text}: ${article}`);

    expect([...new Set(without)]).toStrictEqual([]);
  });

  it.each(lawCards)(
    "$id leaves nobody out by what’s true of only some of its workplaces",
    (card) => {
      const except = [card.who, ...card.groups].flatMap((some) => some.except ?? []);
      const reaches = card.groups.flatMap((group) => group.reaches);

      const leftOut = [
        ...except.flatMap((clause) =>
          COMPANY_FACTS.filter((fact) => clause.for.is?.[fact] !== undefined),
        ),
        ...reaches.flatMap(({ is }) => COMPANY_FACTS.filter((fact) => is?.[fact] === false)),
      ];

      expect(leftOut.filter((fact) => !isWorkplaceFact(fact))).toStrictEqual([]);

      // What somebody there does is never what everybody does.
      const onlyDoes = except.filter(
        ({ for: { count, is, places, riskGrade } }) => !count && !is && !places && !riskGrade,
      );

      expect(onlyDoes).toStrictEqual([]);
    },
  );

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

  it.each(quoted)("$id says no number that the words it cites don’t have", (card) => {
    expect(listUnquotedAmounts(card)).toStrictEqual([]);
    expect(listUnquotedCounts(card)).toStrictEqual([]);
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

describe(decideReach, () => {
  const place = { country: "BR" };

  it.each<[string, RequirementFacts, boolean]>([
    ["a company that says it has a CIPA", { is: { hasCipa: true }, place }, true],
    ["20 people at risk grade 3", { counts: { inWorkplace: 20 }, place, riskGrade: 3 }, true],
    ["80 people at risk grade 1", { counts: { inWorkplace: 80 }, place, riskGrade: 1 }, false],
    ["20 people and no known grade", { counts: { inWorkplace: 20 }, place }, false],
    ["a CIPA in another country", { is: { hasCipa: true }, place: { country: "PT" } }, false],
  ])("reaches %s: Brazil’s harassment training", (_, facts, reached) => {
    const card = findRequirement("br-harassment");

    expect(card && decideReach(card, facts).reaches === "yes").toBe(reached);
  });

  it.each<[string, string, RequirementFacts, boolean]>([
    [
      "a company in Poland that uses AI",
      "eu-ai-at-work",
      { does: { usesAi: true }, place: { country: "PL" } },
      true,
    ],
    [
      "a company in Poland that doesn’t use AI",
      "eu-ai-at-work",
      { does: { usesAi: false }, place: { country: "PL" } },
      false,
    ],
    [
      "nobody in Brazil: AI at work",
      "eu-ai-at-work",
      { does: { usesAi: true }, place: { country: "BR" } },
      false,
    ],
    [
      "51 people in Spain: LGBTI equality",
      "es-lgbti-equality",
      { counts: { company: 51 }, place: { country: "ES" } },
      true,
    ],
    [
      "50 people in Spain: LGBTI equality",
      "es-lgbti-equality",
      { counts: { company: 50 }, place: { country: "ES" } },
      false,
    ],
    [
      "10 people in France who recruit for others: fair hiring",
      "fr-fair-hiring",
      { counts: { company: 10 }, does: { recruitsForOthers: true }, place: { country: "FR" } },
      true,
    ],
    [
      "a clinic in Spain with somebody at a screen all day: office safety",
      "eu-office-safety",
      { does: { healthCare: true, office: false, screens: true }, place: { country: "ES" } },
      true,
    ],
    [
      "a shop in Germany with a stepladder: tools",
      "eu-machines",
      { does: { retail: true, tools: true }, place: { country: "DE" } },
      true,
    ],
    [
      "a shop in France that sells wine by day: the permit to serve alcohol",
      "fr-alcohol",
      {
        does: { alcohol: true },
        is: { drinksThere: false, sellsAlcoholAtNight: false },
        place: { country: "FR" },
      },
      false,
    ],
    [
      "directors under NIS2: cybersecurity",
      "eu-cyber-directors",
      { is: { inNis2Scope: true }, place: { country: "DE" } },
      true,
    ],
    [
      "a small shop in California",
      "us-work-violence-california",
      {
        counts: { inWorkplaceAtOnce: 4 },
        does: { healthCare: false, shelterOrJail: false },
        is: { followsSafetyProgram: true, openToPublic: true },
        place: { country: "US", region: "CA" },
      },
      true,
    ],
    [
      "a small closed office in California that follows the basic program",
      "us-work-violence-california",
      {
        counts: { inWorkplaceAtOnce: 4 },
        is: { followsSafetyProgram: true, openToPublic: false },
        place: { country: "US", region: "CA" },
      },
      false,
    ],
    [
      "New York with a law of its own",
      "us-harassment-other-states",
      { place: { country: "US", region: "NY" } },
      false,
    ],
    [
      "California, whose course we don’t have",
      "us-harassment-other-states",
      { place: { country: "US", region: "CA" } },
      false,
    ],
    [
      "a manager in a Connecticut company of two",
      "us-harassment-connecticut-delaware-maine",
      { counts: { company: 2 }, groups: ["managers"], place: { country: "US", region: "CT" } },
      true,
    ],
    [
      "Northern Ireland, under its own equality law",
      "gb-harassment",
      { place: { country: "GB", region: "NIR" } },
      false,
    ],
  ])("decides on %s", (_, id, facts, reached) => {
    const card = findLawCard(id);

    expect(card && decideReach(card, facts).reaches === "yes").toBe(reached);
  });
});

describe(getClock, () => {
  const cipa = findRequirement("br-cipa");
  const firstOf = (group: string) => cipa?.groups.find(({ id }) => id === group)?.first ?? [];
  const place = { country: "BR" };

  const daysOf = (facts: RequirementFacts) =>
    (cipa ? listRules(cipa, facts).groups : []).map(({ first, id }) => [
      id,
      first
        .map((clause) => firstOf(id)[clause])
        .flatMap((clause) => (clause?.kind === "says" ? clause.limits : [])),
    ]);

  it("gives a first CIPA’s members their 30 days, and never the one who does a CIPA’s job alone", () => {
    const is = { hasCipa: true, hasNr5Representative: true, isFirstCipa: true };

    expect(daysOf({ is, place, riskGrade: 2 })).toStrictEqual([
      ["members", [{ days: 30 }]],
      ["representative", [{ days: 0 }]],
    ]);
  });

  it("has members at every grade of risk", () => {
    const groups = [1, 2, 3, 4].map((riskGrade) =>
      cipa
        ? listGroups(cipa, { is: { hasCipa: true, hasNr5Representative: false }, place, riskGrade })
        : [],
    );

    expect(groups.every((some) => some.some(({ id }) => id === "members"))).toBe(true);
  });
});
