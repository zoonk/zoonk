import { readWorkDecision } from "../work/work-decision";

type Read = { decision: unknown; personId: string; try: number };

/** Where each student stands on one point of a text, by their latest try a teacher read for its points. */
export function readPointLevels({
  rowId,
  works,
}: {
  rowId: string;
  works: readonly Read[];
}): Map<string, number> {
  return new Map(
    works
      .toSorted((a, b) => a.try - b.try)
      .flatMap((work) => {
        const point = readWorkDecision(work)?.points?.find(({ id }) => id === rowId);
        return point?.level ? [[work.personId, point.level] as const] : [];
      }),
  );
}
