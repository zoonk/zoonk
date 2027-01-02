import { type Scale } from "../places/place-schema";
import { type ColumnKind } from "./cell";

type Scales = Partial<Record<string, Scale>>;

/** The scale each grade's marks are on, and the one its habits of work are on beside them. */
export type GradeScales = { habitScales: Scales; scales: Scales };

/** What a mark of this kind is read on in a grade: a habit's own levels, and the grade's scale for the rest. */
export function pickScale({
  gradeKey,
  habitScales,
  kind,
  scales,
}: GradeScales & { gradeKey: string; kind: ColumnKind }): Scale | null {
  return (kind === "habit" ? habitScales : scales)[gradeKey] ?? null;
}
