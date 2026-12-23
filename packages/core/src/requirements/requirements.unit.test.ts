import { collectJsonStrings } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { type RequirementFacts, appliesTo, pickClause } from "./applies-to";
import { requirementSchema } from "./requirement-contract";
import { findRequirement, requirements } from "./requirements";

/** CERT.br is the national team that answers internet security incidents in Brazil. */
const OFFICIAL_HOSTS: Readonly<Record<string, readonly string[]>> = { BR: ["cert.br", "gov.br"] };

const LEGAL_PROMISE =
  /\bcomplian|\bcompl(?:y|ies)\b|\b(?:meets?|satisf(?:y|ies)|fulfils?) the (?:law|rule)|em conformidade|\b(?:cumpre|atende)m? (?:a|à|às) (?:lei|norma)|dentro da lei/iu;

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

function collectCitedTexts(value: unknown): string[] {
  if (typeof value !== "object" || value === null) {
    return [];
  }

  return "article" in value && "text" in value
    ? [String(value.text)]
    : Object.values(value).flatMap((child) => collectCitedTexts(child));
}

function isOfficial({ country, url }: { country: string; url: string }): boolean {
  const { hostname } = new URL(url);
  const hosts = OFFICIAL_HOSTS[country] ?? [];
  return hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

function getDuplicates(ids: readonly string[]): string[] {
  return ids.filter((id, index) => ids.indexOf(id) !== index);
}

describe("requirement cards", () => {
  it("has one card for each id", () => {
    expect(getDuplicates(requirements.map(({ id }) => id))).toStrictEqual([]);
  });

  it.each(requirements)("$id follows the format", (card) => {
    expect(requirementSchema.safeParse(card).error).toBeUndefined();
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

  it.each(requirements)("$id says every word in English and the place’s languages", (card) => {
    const languages = new Set(["en", ...card.languages]);
    const words = collectWords(card);

    const incomplete = words.filter(
      (texts) => new Set(Object.keys(texts)).symmetricDifference(languages).size > 0,
    );

    expect(incomplete).toStrictEqual([]);
  });

  it.each(requirements)("$id stands on official pages it names", (card) => {
    const country = card.places[0]?.country ?? "";
    const cited = new Set(collectCitedTexts(card));

    expect(card.texts.filter(({ url }) => !isOfficial({ country, url }))).toStrictEqual([]);
    expect(cited).toStrictEqual(new Set(card.texts.map(({ id }) => id)));
  });

  it.each(requirements)("$id never promises that the law is met", (card) => {
    expect(collectJsonStrings(card).filter((text) => LEGAL_PROMISE.test(text))).toStrictEqual([]);
  });
});

describe(appliesTo, () => {
  const place = { country: "BR" };

  it.each<[string, RequirementFacts, boolean]>([
    ["a company that says it has a CIPA", { company: ["hasCipa"], place }, true],
    ["20 people at risk grade 3", { people: { workplace: 20 }, place, riskGrade: 3 }, true],
    ["80 people at risk grade 1", { people: { workplace: 80 }, place, riskGrade: 1 }, false],
    ["20 people and no known grade", { people: { workplace: 20 }, place }, false],
    ["a CIPA in another country", { company: ["hasCipa"], place: { country: "PT" } }, false],
  ])("reaches %s: Brazil’s harassment training", (_, facts, reached) => {
    const card = findRequirement("br-harassment");

    expect(card && appliesTo(card, facts)).toBe(reached);
  });
});

describe(pickClause, () => {
  const cipa = findRequirement("br-cipa");
  const place = { country: "BR" };

  it("counts the hours of the workplace’s own risk grade", () => {
    const facts: RequirementFacts = { place, riskGrade: 3, roles: ["nr5Representative"] };

    expect(pickClause(cipa?.time.minimum ?? [], facts)?.minutes).toBe(960);
  });

  it("gives a first CIPA 30 days, and everybody else none", () => {
    const facts: RequirementFacts = { place, roles: ["cipaMember"] };
    const first = cipa?.when.first ?? [];

    expect(pickClause(first, { ...facts, company: ["isFirstCipa"] })?.days).toBe(30);
    expect(pickClause(first, facts)?.days).toBe(0);
  });
});
