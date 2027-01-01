/** How much of the page speaks for each answer. */
export type Votes = Map<string, number>;

export function vote(votes: Votes, answer: string, weight: number): void {
  votes.set(answer, (votes.get(answer) ?? 0) + weight);
}

/** The answers, the one most of the page speaks for first. */
export function rank(votes: Votes): { answer: string; weight: number }[] {
  return [...votes]
    .map(([answer, weight]) => ({ answer, weight }))
    .toSorted((one, other) => other.weight - one.weight);
}

export function shareOf(votes: Votes, answer: string): number {
  const all = [...votes.values()].reduce((sum, weight) => sum + weight, 0);
  return all > 0 ? (votes.get(answer) ?? 0) / all : 0;
}
