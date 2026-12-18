import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

export type CompareRow = { after: string; before: string; label: string };

/** `hidden`: a picture already shows the change, so the table is read aloud only. */
export function SituationCompare({
  hidden,
  rows,
}: {
  hidden?: boolean;
  rows: readonly CompareRow[];
}) {
  const t = useExtracted();

  const table = (
    <table className="w-full table-fixed text-left" data-slot="situation-compare">
      <thead>
        <tr className="text-muted-foreground text-sm">
          <th className="w-[38%] pb-3 font-normal" scope="col">
            <span className="sr-only">{t("What changed")}</span>
          </th>
          <th className="pb-3 font-normal" scope="col">
            {t("Before")}
          </th>
          <th className="pb-3 font-normal" scope="col">
            {t("Now")}
          </th>
        </tr>
      </thead>

      <tbody>
        {rows.map((row) => {
          const differs = row.before !== row.after;

          return (
            <tr
              className={cn("border-border border-b text-lg", !differs && "text-muted-foreground")}
              key={row.label}
            >
              <th className={cn("py-4 pr-2 font-normal", differs && "font-semibold")} scope="row">
                {row.label}
              </th>
              <td
                className={cn(
                  "py-4 pr-2 whitespace-nowrap tabular-nums",
                  differs && "font-semibold",
                )}
              >
                {row.before}
              </td>
              <td className={cn("py-4 whitespace-nowrap tabular-nums", differs && "font-semibold")}>
                {row.after}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  // A table sizes to its cells whatever its width says, so `sr-only` holds only on a wrapper.
  return hidden ? <div className="sr-only">{table}</div> : table;
}
