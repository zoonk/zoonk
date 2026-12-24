import { apportion } from "@zoonk/utils/apportion";
import { type TestCandidate, spreadLevels, takeInTurns } from "./pick-test";

type Bank<Candidate> = { askedItemIds: ReadonlySet<string>; candidates: readonly Candidate[] };

/** Those the class hasn't met before the ones it has, and the levels in turn. */
function queueOf<Candidate extends TestCandidate>({
  askedItemIds,
  candidates,
  skillIds,
}: Bank<Candidate> & { skillIds: ReadonlySet<string> }): Candidate[] {
  const own = candidates.filter(({ skillId }) => skillIds.has(skillId));

  return [
    ...spreadLevels(own.filter(({ id }) => !askedItemIds.has(id))),
    ...spreadLevels(own.filter(({ id }) => askedItemIds.has(id))),
  ];
}

/** Every question there is, a skill of each group in turn, so however many are taken go through all of them. */
export function pickInTurns<Candidate extends TestCandidate>({
  askedItemIds,
  candidates,
  groups,
}: Bank<Candidate> & { groups: readonly (readonly string[])[] }): Candidate[] {
  const queues = groups.map((skillIds) =>
    takeInTurns(
      skillIds.map((id) => queueOf({ askedItemIds, candidates, skillIds: new Set([id]) })),
      candidates.length,
    ),
  );

  const inTurns = takeInTurns(queues, candidates.length);

  return [
    ...inTurns.filter(({ id }) => !askedItemIds.has(id)),
    ...inTurns.filter(({ id }) => askedItemIds.has(id)),
  ];
}

type Ask = { id: string; skillIds: readonly string[]; topic: string | null };

/**
 * An exam's paper from its own list: each topic gets as much of it as it has of the list, and its codes take
 * turns. What a topic has no questions for goes to the others. In the list's order.
 */
export function pickListed({
  askedItemIds,
  asks,
  candidates,
  questions,
}: Bank<TestCandidate> & { asks: readonly Ask[]; questions: number }): string[] {
  const topics = [...Map.groupBy(asks, ({ topic }) => topic).values()];
  const quotas = apportion({ total: questions, weights: topics.map((topic) => topic.length) });
  const picked = new Map<string, string>();

  // One question can answer to several codes, and is asked once.
  const takeFrom = (own: readonly Ask[], most: number) => {
    const queues = own.map(({ skillIds }) =>
      queueOf({ askedItemIds, candidates, skillIds: new Set(skillIds) }),
    );

    let left = most;
    let took = true;

    while (left > 0 && took) {
      took = false;

      for (const [index, queue] of queues.entries()) {
        const next = left > 0 ? queue.find(({ id }) => !picked.has(id)) : undefined;

        if (next) {
          picked.set(next.id, own[index]?.id ?? "");
          left -= 1;
          took = true;
        }
      }
    }
  };

  for (const [index, topic] of topics.entries()) {
    takeFrom(topic, quotas[index] ?? 0);
  }

  takeFrom(asks, questions - picked.size);

  const places = new Map(asks.map(({ id }, index) => [id, index]));

  return [...picked]
    .toSorted(([, a], [, b]) => (places.get(a) ?? 0) - (places.get(b) ?? 0))
    .map(([itemId]) => itemId);
}
