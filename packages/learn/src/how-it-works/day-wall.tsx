import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { LOOSE_CARD } from "./drawing-parts";

const DAYS_IN_A_ROW = 300;
const DAYS = 48;

/** An app's wall of checked days, and the one big number it counts up to. */
export function DayWall() {
  const t = useExtracted();

  return (
    <div className={cn(LOOSE_CARD, "rounded-2xl p-6")} style={{ width: "18em" }}>
      <p className="flex items-baseline gap-1.5 leading-none">
        <span className="font-semibold tracking-tight tabular-nums" style={{ fontSize: "3.4em" }}>
          {DAYS_IN_A_ROW}
        </span>
        <span className="text-muted-foreground font-medium">
          {t({
            description:
              "After a big number, on a drawing of an app's wall of checked days: how many days in a row somebody opened it. Without the number.",
            message: "days in a row",
          })}
        </span>
      </p>
      <div className="mt-5 grid gap-1.5" style={{ gridTemplateColumns: "repeat(8, 1fr)" }}>
        {Array.from({ length: DAYS }, (_, day) => (
          <span className="bg-foreground/15 aspect-square rounded-md" key={day} />
        ))}
      </div>
    </div>
  );
}
