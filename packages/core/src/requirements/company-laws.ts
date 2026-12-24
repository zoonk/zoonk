import {
  type MissingFact,
  type RequirementFacts,
  appliesTo,
  decideConditions,
  decideReach,
} from "./applies-to";
import { type KindOfWork, type LawCard, type RequirementPlace } from "./requirement-contract";
import { lawCards } from "./requirements";

export type CompanyLaw = {
  card: LawCard;
  /** Whether a law orders it for this company, or it only helps. */
  isOrdered: boolean;
  /** Something about the company isn't known yet, so it may not reach it. */
  isUnsure: boolean;
};

export type LawQuestion = Exclude<MissingFact, { kind: "work" }> | WorkQuestion;
type WorkQuestion = { kind: "work"; options: KindOfWork[] };

/**
 * The cheapest to answer come first, and one that settles a law spares the ones after it: whoever says there's
 * a CIPA isn't asked for the risk grade.
 */
const QUESTION_ORDER: readonly MissingFact["kind"][] = ["work", "company", "people", "riskGrade"];

/** Whether a law orders it for this company: `basis` says it for everybody, and `orderedFor` for some. */
function decideOrder({ basis, orderedFor }: LawCard, facts: RequirementFacts) {
  if (basis === "law" || !orderedFor) {
    return { reaches: basis === "law" ? "yes" : "no" } as const;
  }

  return decideConditions(
    orderedFor.map((clause) => clause.for),
    facts,
  );
}

/** A law orders it, and may reach a company like this one. What isn't known doesn't count as an order. */
export function isOrderedFor(card: LawCard, facts: RequirementFacts): boolean {
  return decideOrder(card, facts).reaches === "yes" && decideReach(card, facts).reaches !== "no";
}

/** The same, once we know it reaches them. */
export function isAskedOf(card: LawCard, facts: RequirementFacts): boolean {
  return appliesTo(card, facts) && isOrderedFor(card, facts);
}

/** Everything there's a card for that reaches a company like this one, in the cards' order. */
export function listCompanyLaws(facts: RequirementFacts): CompanyLaw[] {
  return lawCards.flatMap((card) => {
    const { reaches } = decideReach(card, facts);

    return reaches === "no"
      ? []
      : [{ card, isOrdered: isOrderedFor(card, facts), isUnsure: reaches === "maybe" }];
  });
}

/** Names a question, so one nobody could answer isn't asked again. */
export function getLawQuestionKey(asked: LawQuestion | MissingFact): string {
  if (asked.kind === "company") {
    return `company:${asked.fact}`;
  }

  return asked.kind === "people" ? `people:${asked.at}` : asked.kind;
}

/** Only the kinds of work a law of that place names. */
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
 * What to ask a company next, so its list is right. One question at a time, since an answer can make the rest
 * unnecessary. `skipped` are the ones it doesn't know. Null: nothing left would change the list.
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
