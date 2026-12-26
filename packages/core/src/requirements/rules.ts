import { listAnswers, listRoundAnswers, listSaid } from "./claims";
import { listGroups } from "./clocks";
import { type LawCard, type LawCondition, type LawGroup } from "./requirement-contract";
import { listLawTexts } from "./requirements";
import { type LawReader, type Place, holdsIn } from "./where";

type Clause = { for?: LawCondition; kind: "notRead" | "says" | "silent"; when?: unknown };

type Places = number[];
type GroupRules = Record<"again" | "first" | "holds" | "lasts" | "starts", Places> & { id: string };

/** What a law's card says in one place, by the schedule a company picked: for each claim, the places of its clauses that answer it. */
export type LawRules = {
  before: Places;
  cost: Places;
  groups: GroupRules[];
  keepFor: Places;
  keeps: Places;
  online: Places;
  /** Where it's read for, so no line there says its own place again. */
  place: Place;
  /** The ids of those to open, the main one first. */
  texts: string[];
};

type Pick = (claim: readonly Clause[], togetherOr: "all" | "first") => Places;

function toPlaces(claim: readonly Clause[], answers: readonly Clause[]): Places {
  return answers.map((clause) => claim.indexOf(clause));
}

/** Of those that count together, every one that says something, and otherwise the answer that says none does. */
function pickFor(reader: LawReader): Pick {
  return (claim, togetherOr) => {
    const said = togetherOr === "all" ? listSaid(claim, reader) : [];
    return toPlaces(claim, said.length > 0 ? said : listAnswers(claim, reader));
  };
}

function toGroupRules(group: LawGroup, company: LawReader): GroupRules {
  const reader = { ...company, groups: [group.id] };
  const pick = pickFor(reader);

  return {
    again: pick(group.again, "first"),
    first: pick(group.first, "first"),
    holds: pick(group.holds, "first"),
    id: group.id,
    lasts: toPlaces(group.lasts, listRoundAnswers<LawGroup["lasts"][number]>(group.lasts, reader)),
    starts: pick(group.starts, "all"),
  };
}

/** Without those of other places, so nobody in Delaware is sent to the law of Connecticut. */
export function listTextsHere(card: LawCard, reader: LawReader): string[] {
  const texts = listLawTexts(card);

  const here = texts.filter(
    ({ place }) => !place || holdsIn([place].flat(), reader.place) !== "no",
  );

  return (here.length > 0 ? here : texts).map(({ id }) => id);
}

/**
 * The law every page and every paper names, as it's read in a place. None while its state could make it another one,
 * so no proof names the law of somewhere else.
 */
export function findLawText(
  card: LawCard,
  { place }: { place: Place },
): LawCard["texts"][number] | null {
  return (
    listLawTexts(card).find(
      (text) => !text.place || holdsIn([text.place].flat(), place) === "yes",
    ) ?? null
  );
}

/** A clause about one group says nothing of another, so each group's own are picked for it. */
export function listRules(card: LawCard, reader: LawReader): LawRules {
  const pick = pickFor(reader);

  return {
    before: pick(card.before, "all"),
    cost: pick(card.cost, "all"),
    groups: listGroups(card, reader).map((group) => toGroupRules(group, reader)),
    keepFor: pick(card.proof.keepFor, "all"),
    keeps: pick(card.proof.keeps, "all"),
    online: pick(card.online, "first"),
    place: reader.place,
    texts: listTextsHere(card, reader),
  };
}

type Source = LawGroup["from"][number];

/** Every article any part of a card stands on. */
export function listSources(value: unknown): Source[] {
  if (typeof value !== "object" || value === null) {
    return [];
  }

  return "article" in value && "text" in value
    ? [{ article: String(value.article), text: String(value.text) }]
    : Object.values(value).flatMap((child) => listSources(child));
}
