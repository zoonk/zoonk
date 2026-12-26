import { type RequirementFacts } from "./applies-to";
import { listAnswers, listSaid } from "./claims";
import { listGroups } from "./clocks";
import { type LawCard, type LawGroup, type RequirementCondition } from "./requirement-contract";

type Clause = { for?: RequirementCondition; kind: "notRead" | "says" | "silent" };

type Places = number[];
type GroupRules = Record<"again" | "first" | "holds" | "lasts" | "starts", Places> & { id: string };

/** What a law's card says to one company: for each claim, the places of its clauses that answer it. */
export type LawRules = {
  before: Places;
  cost: Places;
  groups: GroupRules[];
  keepFor: Places;
  keeps: Places;
  online: Places;
};

type Pick = (claim: readonly Clause[], togetherOr: "all" | "first") => Places;

function toPlaces(claim: readonly Clause[], answers: readonly Clause[]): Places {
  return answers.map((clause) => claim.indexOf(clause));
}

/** Of those that count together, every one that says something, and otherwise the answer that says none does. */
function pickFor(facts: RequirementFacts): Pick {
  return (claim, togetherOr) => {
    const said = togetherOr === "all" ? listSaid(claim, facts) : [];
    return toPlaces(claim, said.length > 0 ? said : listAnswers(claim, facts));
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

function toRules(card: LawCard, { groups, pick }: { groups: LawGroup[]; pick: Pick }): LawRules {
  return {
    before: pick(card.before, "all"),
    cost: pick(card.cost, "all"),
    groups: groups.map((group) => toGroupRules(group, pick)),
    keepFor: pick(card.proof.keepFor, "all"),
    keeps: pick(card.proof.keeps, "all"),
    online: pick(card.online, "first"),
  };
}

export function listRules(card: LawCard, facts: RequirementFacts): LawRules {
  const groups = listGroups(card, facts);

  return toRules(card, {
    groups: groups.length > 0 ? groups : card.groups.slice(0, 1),
    pick: pickFor(facts),
  });
}

/** For a page that isn't about one company. */
export function listEveryRule(card: LawCard): LawRules {
  return toRules(card, { groups: card.groups, pick: (claim) => [...claim.keys()] });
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
