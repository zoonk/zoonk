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

type Asked = Pair & { isAlone: boolean };

/**
 * The closest first, and whoever is paired isn't paired again. When a line fits two people as well, or two lines fit
 * one, nothing says which it is: each of those is asked about, whatever order the lines came in.
 */
function pairUp(pairs: readonly Pair[]): Asked[] {
  const isTaken = new Set<KnownPerson | Line>();
  const levels = [...Map.groupBy(pairs, ({ fit }) => fit)].toSorted(([a], [b]) => a - b);

  return levels.flatMap(([, all]) => {
    const open = all.filter(({ known, line }) => !isTaken.has(known) && !isTaken.has(line));
    const ofKnown = Map.groupBy(open, ({ known }) => known);
    const ofLine = Map.groupBy(open, ({ line }) => line);

    for (const { known, line } of open) {
      isTaken.add(known).add(line);
    }

    return open.map((pair) => ({
      ...pair,
      isAlone: ofKnown.get(pair.known)?.length === 1 && ofLine.get(pair.line)?.length === 1,
    }));
  });
}

function toDoubt({ isAlone, known, line }: Asked): Doubt {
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

/** Each address of a line that was two counts, so whoever has the second one is still them. */
function isSure(line: Line, known: KnownPerson): boolean {
  return (
    isSureSame(line, known) || line.emails.some((email) => isSureSame({ ...line, email }, known))
  );
}

/** Who of the company each line is: for sure, or once somebody said so. */
export function matchKnown(
  lines: readonly Line[],
  { answers, known }: { answers: Answers; known: readonly KnownPerson[] },
): { doubts: Doubt[]; knownOf: ReadonlyMap<Line, KnownPerson> } {
  const listNear = indexKnown(known);

  const sure = new Map(
    lines.flatMap((line) => {
      const them = listNear(line).find((other) => isSure(line, other));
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

  const byLine = Map.groupBy(pairs, ({ line }) => line);

  const said = open.flatMap((line) => {
    const isThem = ({ known: { id } }: Pair) => line.rows.some((row) => answers[`${id}-${row}`]);
    const them = (byLine.get(line) ?? []).find((pair) => isThem(pair));
    return them ? [[line, them.known] as const] : [];
  });

  return {
    doubts: pairUp(pairs)
      .map((pair) => toDoubt(pair))
      .toSorted((a, b) => a.row - b.row),
    knownOf: new Map([...sure, ...said]),
  };
}
