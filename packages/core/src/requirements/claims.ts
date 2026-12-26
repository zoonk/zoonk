import { type RequirementFacts, decideClause, mayHoldFor } from "./applies-to";
import { type RequirementCondition, type Said } from "./requirement-contract";

type Clause = { for?: RequirementCondition; kind: "notRead" | "says" | "silent" };

/** `notRead` wins over `silent`: one text that's silent says nothing of the one we didn't read. */
export type ClaimKind = Clause["kind"];

/**
 * The clauses that may be a company's answer: every one it could be in, up to the first it's surely in. So
 * what isn't known never picks the easier one by itself.
 */
export function listAnswers<One extends Clause>(
  claim: readonly One[],
  facts: RequirementFacts,
): One[] {
  const decided = claim.map((clause) => ({ clause, reaches: decideClause(clause.for, facts) }));

  const sure = decided.findIndex(({ reaches }) => reaches === "yes");
  const upTo = sure === -1 ? decided : decided.slice(0, sure + 1);
  return upTo.filter(({ reaches }) => reaches !== "no").map(({ clause }) => clause);
}

function isSaid<Claim extends readonly Clause[]>(clause: Claim[number]): clause is Said<Claim> {
  return clause.kind === "says";
}

/** Every clause that says something and may be about this company, whichever comes first. */
export function listSaid<Claim extends readonly Clause[]>(
  claim: Claim,
  facts: RequirementFacts,
): Said<Claim>[] {
  return claim
    .filter((clause) => isSaid<Claim>(clause))
    .filter((clause) => mayHoldFor(clause.for, facts));
}

export function listSaidAnswers<Claim extends readonly Clause[]>(
  claim: Claim,
  facts: RequirementFacts,
): Said<Claim>[] {
  return listAnswers(claim, facts).filter((clause) => isSaid<Claim>(clause));
}

export function getClaimKind(claim: readonly Clause[], facts: RequirementFacts): ClaimKind {
  const kinds = new Set(listAnswers(claim, facts).map(({ kind }) => kind));
  const found = (["says", "notRead", "silent"] as const).find((kind) => kinds.has(kind));
  return found ?? "notRead";
}
