import { type BeltColorOption } from "@/lib/belt-colors";
import { Belt } from "@zoonk/ui/components/belt";
import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { getExtracted } from "next-intl/server";

export async function BeltRack({
  beltColors,
  currentIndex,
}: {
  beltColors: BeltColorOption[];
  currentIndex: number;
}) {
  const t = await getExtracted();

  const shortName = (color: BeltColor) =>
    t(
      "{color, select, white {White} yellow {Yellow} orange {Orange} green {Green} blue {Blue} purple {Purple} brown {Brown} red {Red} gray {Gray} black {Black} other {Belt}}",
      { color },
    );

  return (
    <div className="@container">
      <ol className="@column:grid-cols-10 grid grid-cols-2 gap-y-4 @xs:grid-cols-5">
        {beltColors.map((belt, index) => (
          <li
            aria-current={index === currentIndex ? "step" : undefined}
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
            key={belt.key}
          >
            <span
              aria-label={`${belt.label}, ${index <= currentIndex ? t({ description: "[belt-status] Indicates that the learner has earned the belt.", message: "Earned" }) : t("Upcoming")}`}
              className={cn(
                "flex h-6.5 w-full max-w-8 items-center justify-center rounded-md md:h-9.5 md:max-w-13 md:rounded-lg",
                index === currentIndex && "bg-selected-tint",
              )}
              role="img"
            >
              <Belt className="w-4/5" color={belt.key} tied={index <= currentIndex} />
            </span>

            <span
              aria-hidden="true"
              className={cn(
                "text-2xs px-0.5 text-center leading-tight wrap-anywhere",
                index === currentIndex && "text-foreground font-medium",
                index < currentIndex && "text-muted-foreground",
                index > currentIndex && "text-faint",
              )}
            >
              {shortName(belt.key)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
