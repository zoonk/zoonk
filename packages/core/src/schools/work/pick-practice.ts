import { type PracticeCandidate } from "../../library/items/practice-bank";

/** A few minutes: short enough for the end of a tired day. */
const MOST_QUESTIONS = 8;
/** What comes before the skill warms up, so nobody starts with what they just missed. */
const MOST_BEFORE = 2;

/** Easy first. Of two as hard, the kind asked least so far, so eight in a row don't look the same. */
function takeVaried(candidates: readonly PracticeCandidate[], most: number): PracticeCandidate[] {
  const levels = Map.groupBy(candidates, ({ difficulty }) => difficulty ?? 0);
  const ordered = [...levels].toSorted(([a], [b]) => a - b).flatMap(([, level]) => mixKinds(level));
  return ordered.slice(0, most);
}

function mixKinds(level: readonly PracticeCandidate[]): PracticeCandidate[] {
  const kinds = [...Map.groupBy(level, ({ format }) => format).values()];
  const longest = Math.max(0, ...kinds.map((kind) => kind.length));

  return Array.from({ length: longest }, (_, turn) =>
    kinds.flatMap((kind) => kind[turn] ?? []),
  ).flat();
}

/**
 * The questions of a practice, by rules anyone can read: at most two on what's learned before the skill,
 * then the skill's own, easy ones first. Ones these students already answered come last.
 */
export function pickPractice({
  answeredItemIds,
  candidates,
  skillId,
}: {
  answeredItemIds: ReadonlySet<string>;
  candidates: readonly PracticeCandidate[];
  skillId: string;
}): string[] {
  const own = candidates.filter((item) => item.skillId === skillId);
  const isNew = ({ id }: PracticeCandidate) => !answeredItemIds.has(id);

  const before = takeVaried(
    candidates.filter((item) => item.skillId !== skillId && isNew(item)),
    MOST_BEFORE,
  );

  const fresh = takeVaried(
    own.filter((item) => isNew(item)),
    MOST_QUESTIONS - before.length,
  );

  const again = takeVaried(
    own.filter((item) => !isNew(item)),
    MOST_QUESTIONS - before.length - fresh.length,
  );

  const picked = [...fresh, ...again];
  return picked.length === 0 ? [] : [...before, ...picked].map(({ id }) => id);
}
