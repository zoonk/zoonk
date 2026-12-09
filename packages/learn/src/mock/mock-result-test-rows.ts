import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";

export type MockPoints = NonNullable<MockResult["points"]>;
export type Tally = Omit<MockPoints, "parts" | "unjudged">;
export type TestRow = Tally & { name: string | null; qualifying: boolean };
export type WrittenPart = NonNullable<MockPoints["written"]>[number];

export function getWrittenRows(points: MockPoints): WrittenPart[] {
  return (points.written ?? []).filter((part) => part.range || part.minimum);
}

/** The exam's tests in its order; the total joins them when it has a minimum of its own. */
export function toTestRows(points: MockPoints): TestRow[] {
  return [
    ...points.parts,
    ...(points.minimum ? [{ ...points, name: null, qualifying: false }] : []),
  ];
}

export function hasTestRows(points: MockPoints | null | undefined): points is MockPoints {
  return Boolean(
    points &&
    (points.parts.length > 0 ||
      points.minimum ||
      points.unjudged.length > 0 ||
      getWrittenRows(points).length > 0),
  );
}

/**
 * True when the mock exam checked at least one minimum and every one was reached. A written part's
 * minimum is at best likely reached, so a mock with one never says every minimum was.
 */
export function reachedEveryMinimum(points: MockPoints | null | undefined): boolean {
  const rows = hasTestRows(points) ? toTestRows(points) : [];

  return (
    rows.some((row) => row.met === true) &&
    rows.every((row) => row.met !== false) &&
    !points?.written?.some((part) => part.minimum)
  );
}
