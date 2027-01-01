const MOST_COLUMNS = 7;
const GAP = 1;

/**
 * Two pictures side by side on a phone, up to seven on a wide screen, by the room there is. `fill`
 * lets a few of them share the whole row; without it each keeps the width it has in a full one. Text
 * set very large leaves one a row.
 */
export function pictureColumns({
  fill = false,
  least,
  most = MOST_COLUMNS,
  whole = "0px",
}: {
  fill?: boolean;
  /** In rem, the least each takes where there's room for more than two. */
  least: number;
  /** How many share a row at most. */
  most?: number;
  /** What each takes at least whatever the rest says, such as a whole row. */
  whole?: string;
}): React.CSSProperties {
  const width = [
    whole,
    `min(9rem, 100%)`,
    `min(${least}rem, (100% - ${GAP}rem) / 2)`,
    `(100% - ${(most - 1) * GAP}rem) / ${most}`,
  ].join(", ");

  return {
    columnGap: `${GAP}rem`,
    gridTemplateColumns: `repeat(${fill ? "auto-fit" : "auto-fill"}, minmax(max(${width}), 1fr))`,
  };
}
