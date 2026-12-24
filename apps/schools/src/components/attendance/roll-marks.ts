import { type Roll } from "@zoonk/core/schools/attendance/see-roll";

export type RollCode = Roll["codes"][number];
export type RollMarks = ReadonlyMap<string, string>;

export function findCode(
  codes: readonly RollCode[],
  meaning: RollCode["meaning"],
): RollCode | null {
  return codes.find((code) => code.meaning === meaning) ?? null;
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
  const here = new Set(
    codes
      .filter(({ meaning }) => meaning === "late" || meaning === "present")
      .map(({ key }) => key),
  );

  return of - [...marks.values()].filter((code) => !here.has(code)).length;
}
