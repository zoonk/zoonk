import { type LawCondition, type Said } from "./requirement-contract";
import { type LawReader, holdsFor } from "./where";

type Clause = { for?: LawCondition; kind: "notRead" | "says" | "silent"; when?: unknown };

/** `notRead` wins over `silent`: one text that's silent says nothing of the one we didn't read. */
export type ClaimKind = Clause["kind"];

/** The clauses that may answer a reader: every one that could be theirs, up to the first that surely is. */
export function listAnswers<One extends Clause>(claim: readonly One[], reader: LawReader): One[] {
  const held = claim.map((clause) => ({ clause, holds: holdsFor(clause, reader) }));
  const sure = held.findIndex(({ holds }) => holds === "yes");
  const upTo = sure === -1 ? held : held.slice(0, sure + 1);
  return upTo.filter(({ holds }) => holds !== "no").map(({ clause }) => clause);
}

type Timed = Clause & { round?: "again" | "first" };

const ROUNDS = ["first", "again"] as const;

/** The first time and each one after it may take other hours, so each has its own answer. One about neither is both's. */
export function listRoundAnswers<One extends Timed>(
  claim: readonly One[],
  reader: LawReader,
): One[] {
  const answers = ROUNDS.flatMap((round) =>
    listAnswers(
      claim.filter((clause) => (clause.round ?? round) === round),
      reader,
    ),
  );

  return [...new Set(answers)];
}

export function isSaid<Claim extends readonly Clause[]>(
  clause: Claim[number],
): clause is Said<Claim> {
  return clause.kind === "says";
}

/** Every clause that says something and may be about this reader, whichever comes first. */
export function listSaid<Claim extends readonly Clause[]>(
  claim: Claim,
  reader: LawReader,
): Said<Claim>[] {
  return claim
    .filter((clause) => isSaid<Claim>(clause))
    .filter((clause) => holdsFor(clause, reader) !== "no");
}
