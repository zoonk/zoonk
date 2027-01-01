import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { LOOSE_CARD } from "./drawing-parts";

const DAYS = 48;

/** An app's wall of checked days, which counts coming back and nothing else. */
export function DayWall({ count }: { count: number }) {
  const t = useExtracted();

  return (
    <div className={cn(LOOSE_CARD, "w-[18em] rounded-[1.1em] p-[1.3em]")}>
      <p className="flex items-baseline gap-[0.4em] leading-none">
        <span className="text-[3.4em] font-bold tracking-tighter tabular-nums">{count}</span>
        <span className="text-muted-foreground text-[1.1em] font-medium">
          {t({
            description:
              "After a big number, on a drawing of an app's wall of checked days: how many days in a row somebody opened it. Without the number.",
            message: "days in a row",
          })}
        </span>
      </p>
      <div className="mt-[1.2em] grid grid-cols-8 gap-[0.4em]">
        {Array.from({ length: DAYS }, (_, day) => (
          <span className="bg-foreground/15 aspect-square rounded-[0.4em]" key={day} />
        ))}
      </div>
    </div>
  );
}
