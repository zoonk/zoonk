import { listNearSubjects } from "../../requirements/laws-here";
import { type LawCard } from "../../requirements/requirement-contract";
import { lawCards } from "../../requirements/requirements";
import { findLawText } from "../../requirements/rules";
import { type Place, holdsIn } from "../../requirements/where";
import { isTheirOwn, listLawSubjects, toPlainWords } from "./law-words";

const RULE = /(?<![\p{L}\p{N}])(?<letters>\p{L}{1,4})[ -]?(?<number>\d+)(?![\p{L}\p{N}])/gu;

/** "NR 32", "NR-32" and "NR32" are one rule. */
function toFlat(words: string): string {
  const plain = toPlainWords(words).replaceAll(RULE, "$<letters>$<number>");
  return ` ${plain.replaceAll(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
}

type Named = { cards: readonly LawCard[]; place: Place };

function listRules(words: string): Set<string> {
  return new Set(
    [...toPlainWords(words).matchAll(RULE)].map(
      ({ groups: { letters, number } = {} }) => `${letters}${number}`,
    ),
  );
}

function readText(card: LawCard, place: Place | undefined): string {
  const law = place && findLawText(card, { place })?.name;
  return law ? toFlat(law) : "";
}

/** By its text's name, the longest one said: "NR-17" is three trainings, and "NR-17 Anexo II" is one of them. */
function listByText(title: string, { cards, place }: Named): LawCard[] {
  const said = toFlat(title);

  const [longest] = cards
    .map((card) => readText(card, place))
    .filter((text) => text !== "" && said.includes(text))
    .toSorted((one, other) => other.length - one.length);

  return longest ? cards.filter((card) => readText(card, place).startsWith(longest)) : [];
}

/** "NR-32" is Brazil's, and a rule of another place is nobody's law here, whatever it's about. */
function isRuleElsewhere(rules: ReadonlySet<string>, { cards, place }: Named): boolean {
  const has = (card: LawCard, where: Place | undefined) =>
    [...listRules(readText(card, where))].some((rule) => rules.has(rule));

  return (
    !cards.some((card) => has(card, place)) && lawCards.some((card) => has(card, card.places[0]))
  );
}

/**
 * The law of a place that a training's name is, or names: what people call it, its rule's number or its text's name.
 * Where that says several, only the one that's on the company's list. Null for a name that only sounds like one, or
 * that has two rules in it, since neither stands for both.
 */
export function findNamedLaw(
  title: string,
  { listedIds, place }: { listedIds: ReadonlySet<string>; place: Place },
): LawCard | null {
  const here = lawCards.filter(
    ({ id, places }) => listedIds.has(id) || holdsIn(places, place) === "yes",
  );

  const rules = listRules(title);

  if (isTheirOwn(title) || rules.size > 1 || isRuleElsewhere(rules, { cards: here, place })) {
    return null;
  }

  const meant = listLawSubjects(title, { isSure: true }).flatMap(
    (subject) =>
      listNearSubjects(subject)
        .map((one) => here.filter((card) => card.subject === one))
        .find((some) => some.length > 0) ?? [],
  );

  const cards = [...new Set(meant.length > 0 ? meant : listByText(title, { cards: here, place }))];
  const listed = cards.filter(({ id }) => listedIds.has(id));
  const [only, ...others] = listed.length > 0 ? listed : cards;
  return only && others.length === 0 ? only : null;
}
