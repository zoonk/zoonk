import { createHash } from "node:crypto";
import { type TeamsPoint } from "@zoonk/db";
import { toTerms } from "../../../library/sources/material-pages";

export type FoundPoint = {
  isAboutNeed: boolean;
  page: number | null;
  sourceId: string;
  textHash: string;
  words: string;
};

export type KnownPoint = Pick<
  TeamsPoint,
  "earlierWords" | "id" | "key" | "sourceId" | "state" | "words"
>;

type Placed = Pick<FoundPoint, "page" | "textHash">;

export type Reconciled = {
  /** Said as before: whatever somebody settled about them stays. */
  kept: (Placed & { id: string })[];
  /** The page says it another way now, so each opens again with what it said before. */
  reworded: (Placed & { earlierWords: string; id: string; words: string })[];
  /** Nobody had read these. */
  added: (Omit<FoundPoint, "isAboutNeed"> & { key: string })[];
  /** The page stopped saying them. */
  gone: string[];
};

/** More than half of their words in common, and it's the same rule, changed. */
const SAME_RULE = 0.5;

function fold(words: string): string {
  return words.replaceAll(/\s+/gu, " ").trim().toLowerCase();
}

export function toPointKey({ sourceId, words }: Pick<FoundPoint, "sourceId" | "words">): string {
  return createHash("sha256")
    .update(`${sourceId}\n${fold(words)}`)
    .digest("hex");
}

function countShared(one: string, other: string): number {
  const [first, second] = [toTerms(one), toTerms(other)];
  const shared = [...first].filter((term) => second.has(term)).length;
  const size = Math.max(first.size, second.size);
  return size === 0 ? 0 : shared / size;
}

function findClosest(found: FoundPoint, candidates: readonly KnownPoint[]): KnownPoint | null {
  const [closest] = candidates
    .filter(({ sourceId }) => sourceId === found.sourceId)
    .map((point) => ({ point, score: countShared(found.words, point.words) }))
    .filter(({ score }) => score > SAME_RULE)
    .toSorted((one, other) => other.score - one.score);

  return closest?.point ?? null;
}

function takeReworded(
  found: readonly FoundPoint[],
  known: readonly KnownPoint[],
): { fresh: FoundPoint[]; left: KnownPoint[]; reworded: Reconciled["reworded"] } {
  const taken = new Set<string>();

  // In the page's order, so of two new rules like an old one the first is the one that changed.
  const pairs = found.map((point) => {
    const before = findClosest(
      point,
      known.filter(({ id }) => !taken.has(id)),
    );

    if (before) {
      taken.add(before.id);
    }

    return { before, point };
  });

  return {
    fresh: pairs.flatMap(({ before, point }) => (before ? [] : [point])),
    left: known.filter(({ id }) => !taken.has(id)),
    reworded: pairs.flatMap(({ before, point: { page, textHash, words } }) =>
      before
        ? [
            {
              earlierWords: before.earlierWords ?? before.words,
              id: before.id,
              page,
              textHash,
              words,
            },
          ]
        : [],
    ),
  };
}

/**
 * What a new reading of the documents changes in what was read before. Nothing somebody settled is asked twice, and
 * a rule that changed is never taken for one that was settled.
 */
export function reconcilePoints({
  found,
  known,
}: {
  found: readonly FoundPoint[];
  known: readonly KnownPoint[];
}): Reconciled {
  const byWords = new Map(known.map((point) => [`${point.sourceId}:${fold(point.words)}`, point]));
  const unique = [...new Map(found.map((point) => [toPointKey(point), point])).values()];

  const same = unique.flatMap((point) => {
    const before = byWords.get(`${point.sourceId}:${fold(point.words)}`);
    return before ? [{ before, point }] : [];
  });

  const sameIds = new Set(same.map(({ before }) => before.id));
  const samePoints = new Set(same.map(({ point }) => point));

  const { fresh, left, reworded } = takeReworded(
    unique.filter((point) => !samePoints.has(point)),
    known.filter(({ id }) => !sameIds.has(id)),
  );

  return {
    added: fresh.map(({ isAboutNeed: _isAboutNeed, ...point }) => ({
      ...point,
      key: toPointKey(point),
    })),
    gone: left.map(({ id }) => id),
    kept: same.map(({ before: { id }, point: { page, textHash } }) => ({ id, page, textHash })),
    reworded,
  };
}
