import { SidewaysScroll } from "@zoonk/ui/components/sideways-scroll";
import { cn } from "@zoonk/ui/lib/utils";
import { type MarkdownTableAlign } from "@zoonk/utils/markdown-table";
import { SpokenMath } from "../rich-text/spoken-math";
import { SURFACE_CLASS } from "./surface";

function getCellClass(align: MarkdownTableAlign | undefined) {
  return cn(
    "p-2 align-top first:ps-4 last:pe-4",
    align === "right" && "text-right tabular-nums",
    align === "center" && "text-center tabular-nums",
    (align === "left" || !align) && "text-left",
  );
}

function ColumnHeader({
  align,
  children,
  isOfTwo,
}: {
  align: MarkdownTableAlign | undefined;
  children: React.ReactNode;
  /** Two columns leave even the smallest phone room for both names on one line. */
  isOfTwo: boolean;
}) {
  return (
    <th className={cn(getCellClass(align), "narrow-words font-semibold")} scope="col">
      <span className={cn("block", isOfTwo && "w-max max-w-28 min-w-full")}>
        <SpokenMath>{children}</SpokenMath>
      </span>
    </th>
  );
}

export function RichTable<TCell>({
  align,
  className,
  header,
  label,
  renderCell,
  rows,
}: {
  align: readonly MarkdownTableAlign[];
  className?: string;
  header: readonly TCell[];
  label: string;
  renderCell: (cell: TCell) => React.ReactNode;
  rows: readonly (readonly TCell[])[];
}) {
  return (
    <div
      className={cn(SURFACE_CLASS, "max-w-full overflow-hidden", className)}
      data-slot="rich-table"
    >
      <SidewaysScroll className="rounded-xl pb-0.5" label={label} role="region">
        <table className="text-foreground text-block w-full border-collapse leading-snug">
          <thead className="bg-muted">
            <tr>
              {header.map((cell, index) => {
                const key = `head-${index}`;

                return (
                  <ColumnHeader align={align[index]} isOfTwo={header.length === 2} key={key}>
                    {renderCell(cell)}
                  </ColumnHeader>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {rows.map((row, rowIndex) => {
              const rowKey = `row-${rowIndex}`;

              return (
                <tr className="border-border border-t" key={rowKey}>
                  {row.map((cell, index) => {
                    const key = `cell-${index}`;

                    return (
                      <td className={getCellClass(align[index])} key={key}>
                        {renderCell(cell)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </SidewaysScroll>
    </div>
  );
}
