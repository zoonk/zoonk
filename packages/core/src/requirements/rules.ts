import { listAnswers, listSaid } from "./claims";
import { listGroups } from "./clocks";
import { type LawCard, type LawCondition, type LawGroup } from "./requirement-contract";
import { listLawTexts } from "./requirements";
import { type LawReader, holdsIn } from "./where";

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

function toGroupRules(group: LawGroup, pick: Pick): GroupRules {
  return {
    again: pick(group.again, "first"),
    first: pick(group.first, "first"),
    holds: pick(group.holds, "first"),
    id: group.id,
    lasts: pick(group.lasts, "first"),
    starts: pick(group.starts, "all"),
  };
}

function toRules(
  card: LawCard,
  {
    groups,
    pickOf,
    texts,
  }: {
    groups: LawGroup[];
    /** Of one group, or of everybody: a clause about one group says nothing of another. */
    pickOf: (groups?: readonly string[]) => Pick;
    texts: string[];
  },
): LawRules {
  const pick = pickOf();

  return {
    before: pick(card.before, "all"),
    cost: pick(card.cost, "all"),
    groups: groups.map((group) => toGroupRules(group, pickOf([group.id]))),
    keepFor: pick(card.proof.keepFor, "all"),
    keeps: pick(card.proof.keeps, "all"),
    online: pick(card.online, "first"),
    texts,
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

export function listRules(card: LawCard, reader: LawReader): LawRules {
  return toRules(card, {
    groups: listGroups(card, reader),
    pickOf: (groups) => pickFor({ ...reader, groups }),
    texts: listTextsHere(card, reader),
  });
}

/** For a page that isn't about one place. */
export function listEveryRule(card: LawCard): LawRules {
  return toRules(card, {
    groups: card.groups,
    pickOf: () => (claim) => [...claim.keys()],
    texts: listLawTexts(card).map(({ id }) => id),
  });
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
