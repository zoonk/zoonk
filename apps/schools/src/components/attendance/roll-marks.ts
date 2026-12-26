import { type Roll } from "@zoonk/core/schools/attendance/see-roll";

export type RollCode = Roll["codes"][number];
export type RollMarks = ReadonlyMap<string, string>;

/** What a teacher changed of one student: what the screen said when they tapped, and what they say. Null is here. */
type Tap = { now: string | null; was: string | null };

/** By enrollment. They stay on top when a newer list comes in under them. */
export type RollTaps = ReadonlyMap<string, Tap>;

export const NO_TAPS: RollTaps = new Map();

/** The list with each tapped student as the teacher says, or as the screen said before that tap. */
export function putTaps({
  as,
  marks,
  taps,
}: {
  as: keyof Tap;
  marks: RollMarks;
  taps: RollTaps;
}): RollMarks {
  const next = new Map(marks);

  taps.forEach((tap, id) => {
    const code = tap[as];

    if (code === null) {
      next.delete(id);
    } else {
      next.set(id, code);
    }
  });

  return next;
}

/** The taps that make the list say `next`. */
export function tapTo({
  marks,
  next,
  taps,
}: {
  marks: RollMarks;
  next: RollMarks;
  taps: RollTaps;
}): RollTaps {
  const shown = putTaps({ as: "now", marks, taps });
  const ids = [...new Set([...shown.keys(), ...next.keys()])];

  return new Map([
    ...taps,
    ...ids
      .filter((id) => shown.get(id) !== next.get(id))
      .map((id): [string, Tap] => [
        id,
        { now: next.get(id) ?? null, was: (taps.get(id) ?? { was: marks.get(id) ?? null }).was },
      ]),
  ]);
}

export function findCode(
  codes: readonly RollCode[],
  meaning: RollCode["meaning"],
): RollCode | null {
  return codes.find((code) => code.meaning === meaning) ?? null;
}

/** The codes of whoever is here all the same, such as someone late or on a school trip. */
function listHereCodes(codes: readonly RollCode[]): ReadonlySet<string> {
  return new Set(
    codes
      .filter(({ meaning }) => meaning === "late" || meaning === "present")
      .map(({ key }) => key),
  );
}

/** Everyone but who's away, for any reason. Someone late is here. */
export function countHere({
  codes,
  marks,
  of,
}: {
  codes: readonly RollCode[];
  marks: RollMarks;
  of: number;
}): number {
  const here = listHereCodes(codes);
  return of - [...marks.values()].filter((code) => !here.has(code)).length;
}

/**
 * What a look at a class holding up its cards says: whoever was seen is here, and whoever wasn't is away unless
 * they had a mark already, such as a family's word that they'd be out. The teacher still puts it right by hand,
 * and nothing counts until "Done".
 */
export function markFromCards({
  codes,
  enrollmentIds,
  marks,
  seen,
}: {
  codes: readonly RollCode[];
  enrollmentIds: readonly string[];
  /** As they were before the camera opened. */
  marks: RollMarks;
  seen: ReadonlySet<string>;
}): RollMarks {
  const here = listHereCodes(codes);
  const away = findCode(codes, "unexcused") ?? codes[0];

  return new Map(
    enrollmentIds.flatMap((id): [string, string][] => {
      const code = marks.get(id) ?? null;

      if (seen.has(id)) {
        return code !== null && here.has(code) ? [[id, code]] : [];
      }

      const own = code ?? away?.key;
      return own ? [[id, own]] : [];
    }),
  );
}
