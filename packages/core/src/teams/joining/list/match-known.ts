import { normalizeHeader } from "./column-words";
import { type KnownPerson } from "./find-change";
import { type Answers, type Doubt, type Line, firstRowOf, toSide } from "./join-lines";
import { isWholeName } from "./person-name";
import {
  type Named,
  areTwo,
  hasOneName,
  isSameName,
  isSlipOf,
  isSureSame,
  mayBeSame,
  nearKeysOf,
} from "./same-person";

/** `fit` is lower the more of the line says it's them. */
type Pair = { fit: number; known: KnownPerson; line: Line };

function indexKnown(known: readonly KnownPerson[]): (person: Named) => KnownPerson[] {
  const byKey = Map.groupBy(
    known.flatMap((other, index) => nearKeysOf(other).map((key) => ({ index, key, other }))),
    ({ key }) => key,
  );

  return (person) => {
    const near = new Set(nearKeysOf(person).flatMap((key) => byKey.get(key) ?? []));
    const byId = new Map([...near].map((one) => [one.other.id, one]));

    return [...byId.values()].toSorted((a, b) => a.index - b.index).map(({ other }) => other);
  };
}

/** Null when they can't be one. What comes first weighs more than all that's after it. */
function readFit(line: Line, known: KnownPerson): number | null {
  const kind = [mayBeSame, hasOneName, isSlipOf].findIndex((isSame) => isSame(line, known));

  if (kind === -1) {
    return null;
  }

  const had = new Set(known.teams.map((team) => normalizeHeader(team)));

  const against = [
    !isSameName(line, known),
    areTwo(line.firstDay, known.firstDay),
    line.firstDay === null || line.firstDay !== known.firstDay,
    !line.teams.some((team) => had.has(normalizeHeader(team))),
  ];

  return against.reduce((fit, isAgainst) => fit * 2 + Number(isAgainst), kind);
}

/** The closest two first, so whose line comes first on the list decides nothing. Nobody is two lines. */
function pairUp(pairs: readonly Pair[]): Pair[] {
  const isTaken = new Set<KnownPerson | Line>();

  return pairs
    .toSorted((a, b) => a.fit - b.fit)
    .filter(({ known, line }) => {
      if (isTaken.has(known) || isTaken.has(line)) {
        return false;
      }

      isTaken.add(known).add(line);
      return true;
    });
}

function toDoubt({ known, line }: Pair, { isAlone }: { isAlone: boolean }): Doubt {
  const row = firstRowOf(line);

  return {
    first: toSide(known),
    id: `${known.id}-${row}`,
    into: null,
    isLikely:
      isAlone &&
      isWholeName(line.name) &&
      isSameName(line, known) &&
      !areTwo(line.firstDay, known.firstDay),
    knownId: known.id,
    row,
    second: toSide(line),
  };
}

/**
 * Who of the company each line is: for sure, or once somebody said so. A line that could as well be somebody else, whom
 * no other line is, is asked about both and starts with a no.
 */
export function matchKnown(
  lines: readonly Line[],
  { answers, known }: { answers: Answers; known: readonly KnownPerson[] },
): { doubts: Doubt[]; knownOf: ReadonlyMap<Line, KnownPerson> } {
  const listNear = indexKnown(known);

  const sure = new Map(
    lines.flatMap((line) => {
      const them = listNear(line).find((other) => isSureSame(line, other));
      return them ? [[line, them] as const] : [];
    }),
  );

  const isSomebody = new Set(sure.values());
  const open = lines.filter((line) => !sure.has(line));

  const pairs = open.flatMap((line) =>
    listNear(line).flatMap((other): Pair[] => {
      const fit = isSomebody.has(other) ? null : readFit(line, other);
      return fit === null ? [] : [{ fit, known: other, line }];
    }),
  );

  const paired = pairUp(pairs);
  const isPaired = new Set(paired.map((pair) => pair.known));
  const byLine = Map.groupBy(pairs, ({ line }) => line);

  const said = open.flatMap((line) => {
    const isThem = ({ known: { id } }: Pair) => line.rows.some((row) => answers[`${id}-${row}`]);
    const them = (byLine.get(line) ?? []).find((pair) => isThem(pair));
    return them ? [[line, them.known] as const] : [];
  });

  const doubts = paired.flatMap((pair) => {
    const asWell = (byLine.get(pair.line) ?? []).filter(
      (other) => other.fit === pair.fit && !isPaired.has(other.known),
    );

    return [pair, ...asWell].map((one) => toDoubt(one, { isAlone: asWell.length === 0 }));
  });

  return { doubts: doubts.toSorted((a, b) => a.row - b.row), knownOf: new Map([...sure, ...said]) };
}
