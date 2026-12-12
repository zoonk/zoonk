import { namesMatch } from "../_utils/name-match";
import { type MockCandidate } from "./mock-plan";
import { type Unit, takeQuestions, toUnits } from "./mock-sets";

export type MockRouting = { easier: string[]; harder: string[] };

function withoutNumbers(name: string): string {
  return name.replaceAll(/\d+/gu, " ");
}

export function isNextModule({
  current,
  previous,
}: {
  current: string | null;
  previous: string | null;
}) {
  return Boolean(
    current &&
    previous &&
    current !== previous &&
    namesMatch(withoutNumbers(current), withoutNumbers(previous)),
  );
}

function difficultyOf(unit: Unit): number {
  return unit.reduce((sum, candidate) => sum + (candidate.difficulty ?? 0), 0) / unit.length;
}

/** Units by difficulty within each subject, the subjects mixed in proportion, so a route keeps every subject's share. */
function byDifficulty({ direction, units }: { direction: 1 | -1; units: readonly Unit[] }) {
  return [...Map.groupBy(units, (unit) => unit[0]?.area ?? null).values()]
    .flatMap((group) =>
      group
        .toSorted((first, second) => direction * (difficultyOf(first) - difficultyOf(second)))
        .map((unit, index) => ({ at: (index + 1) / (group.length + 1), unit })),
    )
    .toSorted((first, second) => first.at - second.at)
    .map(({ unit }) => unit);
}

function takeRoute({
  quotas,
  units,
  wanted,
}: {
  quotas: ReadonlyMap<string, number>;
  units: readonly Unit[];
  wanted: number;
}): string[] {
  const ids = new Set(takeQuestions({ pool: units.flat(), quotas, wanted }));
  const chosen = units.filter((unit) => unit.every((candidate) => ids.has(candidate.itemId)));

  // A route asks from easiest to hardest, as the module before it did.
  return takeQuestions({
    pool: byDifficulty({ direction: 1, units: chosen }).flat(),
    quotas,
    wanted,
  });
}

/**
 * Both routes of an adaptive module, picked as any section is (whole texts in their own order, the
 * section's format mix), from the pool's first two routes' worth: the easier route takes their
 * easiest units, the harder one the hardest of the rest. They come out the same length, so routing cuts no text.
 */
export function toRouting({
  pool,
  quotas = new Map(),
  wanted,
}: {
  pool: readonly MockCandidate[];
  quotas?: ReadonlyMap<string, number>;
  wanted: number;
}): MockRouting {
  // Each half of the reserve fills a route on its own, so the split by difficulty can fill both.
  const first = new Set(takeQuestions({ pool, quotas, wanted }));
  const rest = pool.filter((candidate) => !first.has(candidate.itemId));
  const reserved = new Set([...first, ...takeQuestions({ pool: rest, quotas, wanted })]);
  const units = toUnits(pool.filter((candidate) => reserved.has(candidate.itemId)));
  let size = Math.min(wanted, Math.floor(reserved.size / 2));

  for (;;) {
    const easier = takeRoute({
      quotas,
      units: byDifficulty({ direction: 1, units }),
      wanted: size,
    });

    const taken = new Set(easier);

    const harder = takeRoute({
      quotas,
      units: byDifficulty({
        direction: -1,
        units: units.filter((unit) => !unit.some((candidate) => taken.has(candidate.itemId))),
      }),
      wanted: size,
    });

    if (easier.length === harder.length) {
      return { easier, harder };
    }

    size = Math.min(easier.length, harder.length);
  }
}
