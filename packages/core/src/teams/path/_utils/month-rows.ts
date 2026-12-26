import { type Reads } from "../../access/open-door";
import { type SavedRow, savedRowsSchema } from "../path-contract";

export type GivenRow = { from: Date | null; index: number; pathId: string; row: SavedRow };

export function readRows(path: { rows: unknown }): SavedRow[] {
  return savedRowsSchema.parse(path.rows);
}

export async function readGivenRows(
  db: Reads<"teamsPaths">,
  assignments: readonly { pathId: string | null }[],
): Promise<Map<string, GivenRow>> {
  const ids = [...new Set(assignments.flatMap(({ pathId }) => pathId ?? []))];

  if (ids.length === 0) {
    return new Map();
  }

  const paths = await db.query.teamsPaths.findMany({ where: { id: { in: [...ids] } } });

  return new Map(
    paths.flatMap((path) =>
      readRows(path).flatMap((row, index) =>
        row.given.map(({ assignmentId, from }) => [
          assignmentId,
          { from: from ? new Date(from) : null, index, pathId: path.id, row },
        ]),
      ),
    ),
  );
}
