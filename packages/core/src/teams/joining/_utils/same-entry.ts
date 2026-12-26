import { normalizeName } from "../list/person-name";
import { type Named, areApart, hasOneName, isSlipOf, mayBeSame } from "../list/same-person";

type Entry = Named & { id: string };

type Came = Entry & { apartFrom: readonly string[] };

export type SameEntry<Listed> = { isExact: boolean; listed: Listed };

const MOST_OFFERED = 4;

function toWords(name: string): string[] {
  return normalizeName(name).split(" ");
}

/** People type less of their name than a list has: Wesley is Wesley Santos, and José Lima is José Carlos Lima. */
function isPartOf(a: Named, b: Named): boolean {
  const [short = [], long = []] = [toWords(a.name), toWords(b.name)].toSorted(
    (one, two) => one.length - two.length,
  );

  return !areApart(a, b) && short.every((word) => long.includes(word));
}

/**
 * For each of `came`, who have an account, whoever on the list has none and a name like theirs, the same name first.
 * It goes by what the company wrote and they typed, and never by an account's email, which would tell the company
 * whose it is.
 */
export function findSameEntries<Listed extends Entry>(
  came: readonly Came[],
  listed: readonly Listed[],
): Map<string, SameEntry<Listed>[]> {
  const byWord = Map.groupBy(
    listed.flatMap((entry) => toWords(entry.name).map((word) => ({ entry, word }))),
    ({ word }) => word,
  );

  return new Map(
    came.map((person) => {
      const near = new Set(
        toWords(person.name).flatMap((word) => (byWord.get(word) ?? []).map(({ entry }) => entry)),
      );

      const same = [...near]
        .filter(({ id }) => !person.apartFrom.includes(id))
        .filter(
          (entry) =>
            mayBeSame(person, entry) ||
            hasOneName(person, entry) ||
            isSlipOf(person, entry) ||
            isPartOf(person, entry),
        )
        .map((entry) => ({
          isExact: hasOneName(person, entry) && !areApart(person, entry),
          listed: entry,
        }))
        .toSorted((a, b) => Number(b.isExact) - Number(a.isExact))
        .slice(0, MOST_OFFERED);

      return [person.id, same];
    }),
  );
}
