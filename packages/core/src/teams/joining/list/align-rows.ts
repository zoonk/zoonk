import { type Rows } from "./cut-header";

function findMostCommon(places: readonly number[]): number {
  const [best] = [...Map.groupBy(places, (place) => place)].toSorted(
    ([a, some], [b, others]) => others.length - some.length || Math.abs(a - 1) - Math.abs(b - 1),
  );

  return best?.[0] ?? -1;
}

/** "Park, Nina, nina@finch.example" has one more piece than the line above it. */
function joinName(pieces: readonly string[]): string {
  const [family = "", given = ""] = pieces;
  const isTurned = pieces.length === 2 && !pieces.some((piece) => piece.trim().includes(" "));
  return isTurned ? `${given} ${family}` : pieces.join(" ");
}

/**
 * Lines somebody typed leave out what they don't have: "Cida Alves, Warehouse" under "Nina Park, nina@finch.example,
 * Sales". What only one column can hold says where the rest of its line goes.
 */
export function alignRows(
  rows: Rows,
  { isAnchor, joinsNames = false }: { isAnchor: (cell: string) => boolean; joinsNames?: boolean },
): Rows {
  const places = rows.map((row) => row.findIndex((cell) => isAnchor(cell.trim())));
  const usual = findMostCommon(places.filter((place) => place !== -1));
  const width = Math.max(0, ...rows.map((row) => row.length));

  return rows.map((row, index) => {
    const place = places[index] ?? -1;

    if (usual < 1 || place === usual) {
      return row;
    }

    if (place === -1) {
      return joinsNames && row.length > usual && row.length < width
        ? [...row.slice(0, usual), "", ...row.slice(usual)]
        : row;
    }

    if (place < usual) {
      const blanks = Array.from({ length: usual - place }, () => "");
      return [...row.slice(0, place), ...blanks, ...row.slice(place)];
    }

    const extra = place - usual + 1;
    return joinsNames ? [joinName(row.slice(0, extra)), ...row.slice(extra)] : row;
  });
}
