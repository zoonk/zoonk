import {
  type MissingFact,
  type RequirementFacts,
  decideConditions,
  decidePlace,
  decideReach,
} from "./applies-to";
import { getLawQuestionKey } from "./law-question-key";
import { type KindOfWork, type LawCard, type RequirementPlace } from "./requirement-contract";
import { lawCards } from "./requirements";

export type CompanyLaw = { card: LawCard; isOrdered: boolean; isUnsure: boolean };

export type LawQuestion = Exclude<MissingFact, { kind: "work" }> | WorkQuestion;
type WorkQuestion = { kind: "work"; options: KindOfWork[] };

/**
 * The cheapest to answer come first, and one that settles a law spares the ones after it: whoever says there's
 * a CIPA isn't asked for the risk grade.
 */
const QUESTION_ORDER: readonly MissingFact["kind"][] = [
  "region",
  "work",
  "company",
  "people",
  "riskGrade",
];

type Subject = LawCard["subject"];

/** Where a place has no law on the first one, these hold what it does say about it. */
const NEAR_SUBJECTS: Partial<Record<Subject, readonly Subject[]>> = {
  harassment: ["sexualViolence", "equalTreatment"],
  sexualViolence: ["harassment"],
};

export type LawHere =
  | { card: LawCard; kind: "here" }
  | { country: string; kind: "askRegion" }
  | { kind: "none" };

/**
 * A subject's course is another one in each place, so one picked before a company's place was known is picked
 * again with this. `none`: we have no card on it for that place, so nothing of ours stands in for its law.
 */
export function findLawHere({ subject }: LawCard, place: RequirementPlace): LawHere {
  const found = [subject, ...(NEAR_SUBJECTS[subject] ?? [])].map((one): LawHere => {
    const cards = lawCards.filter((card) => card.subject === one);
    const card = cards.find(({ places }) => decidePlace(places, place) === true);

    if (card) {
      return { card, kind: "here" };
    }

    return cards.some(({ places }) => decidePlace(places, place) !== false)
      ? { country: place.country, kind: "askRegion" }
      : { kind: "none" };
  });

  return found.find(({ kind }) => kind !== "none") ?? { kind: "none" };
}

function decideOrder({ basis, orderedFor }: LawCard, facts: RequirementFacts) {
  if (basis === "law" || !orderedFor) {
    return { reaches: basis === "law" ? "yes" : "no" } as const;
  }

  return decideConditions(
    orderedFor.map((clause) => clause.for),
    facts,
  );
}

/** For a law that may reach this company too. What isn't known doesn't count as an order. */
export function isOrderedFor(card: LawCard, facts: RequirementFacts): boolean {
  return decideOrder(card, facts).reaches === "yes" && decideReach(card, facts).reaches !== "no";
}

export function isAskedOf(card: LawCard, facts: RequirementFacts): boolean {
  return decideReach(card, facts).reaches === "yes" && isOrderedFor(card, facts);
}

export function listCompanyLaws(facts: RequirementFacts): CompanyLaw[] {
  return lawCards.flatMap((card) => {
    const { reaches } = decideReach(card, facts);

    return reaches === "no"
      ? []
      : [{ card, isOrdered: isOrderedFor(card, facts), isUnsure: reaches === "maybe" }];
  });
}

function listKindsOfWork(place: RequirementPlace): KindOfWork[] {
  const conditions = lawCards
    .filter((card) => decideReach(card, { place }).reaches !== "no")
    .flatMap(({ orderedFor = [], who }) => [
      ...who.conditions,
      ...orderedFor.map((clause) => clause.for),
    ])
    .filter((condition) => decideConditions([condition], { place }).reaches !== "no");

  return [...new Set(conditions.flatMap(({ work = [] }) => work))];
}

/**
 * One question at a time, since an answer can make the rest unnecessary. `skipped` are the ones the company
 * doesn't know. Null: nothing left would change the list.
 */
export function getNextLawQuestion(
  facts: RequirementFacts,
  skipped: ReadonlySet<string> = new Set(),
): LawQuestion | null {
  const missing = lawCards
    .map((card) => ({ card, reach: decideReach(card, facts) }))
    .filter(({ reach }) => reach.reaches !== "no")
    .flatMap(({ card, reach }) => [reach, decideOrder(card, facts)])
    .flatMap((reach) => (reach.reaches === "maybe" ? reach.missing : []))
    .filter((fact) => !skipped.has(getLawQuestionKey(fact)));

  const next = QUESTION_ORDER.flatMap((kind) => missing.filter((fact) => fact.kind === kind))[0];

  return next?.kind === "work"
    ? { kind: "work", options: listKindsOfWork(facts.place) }
    : (next ?? null);
}
