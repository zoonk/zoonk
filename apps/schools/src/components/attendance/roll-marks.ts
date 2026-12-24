import { type Roll } from "@zoonk/core/schools/attendance/see-roll";

export type RollCode = Roll["codes"][number];
export type RollMarks = ReadonlyMap<string, string>;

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
