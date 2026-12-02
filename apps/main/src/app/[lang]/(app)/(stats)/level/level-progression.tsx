import { type BeltColorOption, getBeltColors } from "@/lib/belt-colors";
import { type BeltLevelDetails } from "@zoonk/core/progress/get-belt-level";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { BELT_COLORS_ORDER, type BeltColor, LEVELS_PER_COLOR } from "@zoonk/utils/belt-level";
import { formatWholeNumber } from "@zoonk/utils/number";
import { getExtracted, getFormatter } from "next-intl/server";
import { BeltRack } from "./belt-rack";

const PERCENT = 100;

const LIGHT_BELTS = new Set<BeltColor>(["white", "yellow", "orange", "green"]);

function Stitching({ className }: { className: string }) {
  return (
    <>
      <span className={cn("absolute top-[27%] border-t border-dashed", className)} />
      <span className={cn("absolute bottom-[27%] border-t border-dashed", className)} />
    </>
  );
}

function RankStripe({ isReached, share }: { isReached: boolean; share?: number }) {
  return (
    <span className="flex h-14 w-full py-3 md:h-16">
      <span
        className={cn(
          "relative flex-1 overflow-hidden rounded-xs",
          isReached && "bg-white",
          !isReached && "bg-black/50 ring-1 ring-inset",
          !isReached && (share === undefined ? "ring-white/15" : "ring-white/35"),
        )}
      >
        {share !== undefined && (
          <span
            className="bg-brain absolute inset-x-0 bottom-0"
            style={{ height: `${share * PERCENT}%` }}
          />
        )}
      </span>
    </span>
  );
}

/** Decorative: the words above it name the belt and its number. */
function BeltDrawing({
  belt,
  className,
  level,
  share,
}: {
  belt: BeltColorOption;
  className?: string;
  level: number;
  share?: number;
}) {
  const band = cn(
    "relative h-14 border-y border-transparent md:h-16",
    belt.bgClass,
    belt.key === "white" && "border-foreground/40",
    // The dark theme lightens Black's token so a small dot shows on the page; drawn this big, a
    // lightened black belt reads as the gray one, so it stays black.
    belt.key === "black" && "bg-black dark:border-white/35",
  );

  const stitch = LIGHT_BELTS.has(belt.key) ? "border-black/15" : "border-white/25";

  return (
    <div
      aria-hidden="true"
      className={cn("grid grid-cols-[36fr_52fr_12fr] md:grid-cols-[60fr_27fr_13fr]", className)}
    >
      <span className={cn(band, "col-start-1 row-start-1 rounded-l-lg border-l")}>
        <Stitching className={cn("right-2 left-2.5", stitch)} />
      </span>

      <span
        className={cn(
          "col-start-2 row-start-1",
          belt.key === "black" ? "bg-red-700" : "bg-neutral-950",
        )}
      />

      <span className={cn(band, "col-start-3 row-start-1 rounded-r-lg border-r")}>
        <Stitching className={cn("right-2.5 left-2", stitch)} />
      </span>

      <span className="col-start-2 row-span-2 row-start-1 flex justify-between px-2.5 md:px-4">
        {Array.from({ length: LEVELS_PER_COLOR }, (_, index) => (
          <span className="flex w-1 md:w-1.5" key={index}>
            <RankStripe isReached={index < level} share={index === level ? share : undefined} />
          </span>
        ))}
      </span>
    </div>
  );
}

/** The next number to reach, or on a belt's tenth the next belt, and how much Brain Power is left. */
async function NextStep({
  level,
  nextBelt,
}: {
  level: BeltLevelDetails;
  nextBelt?: BeltColorOption;
}) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);

  if (level.isMaxLevel) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <DoneMark />
        {t("Every belt earned")}
      </p>
    );
  }

  return (
    <PageSection aria-labelledby="level-next">
      <PageSectionHeader>
        <PageSectionTitle id="level-next">
          {nextBelt && level.level === LEVELS_PER_COLOR
            ? nextBelt.label
            : t("Level {level}", { level: String(level.level + 1) })}
        </PageSectionTitle>
        <PageSectionDetail>
          {t({
            description:
              "How much Brain Power is left to the next level, with the unit's short form, such as “160 BP to go”.",
            message: "{points} BP to go",
            values: { points: formatWholeNumber({ format, value: level.bpToNextLevel }) },
          })}
        </PageSectionDetail>
      </PageSectionHeader>
      <Meter className="h-2">
        <MeterFill className="bg-brain" share={level.progressInLevel / level.bpPerLevel} />
      </Meter>
    </PageSection>
  );
}

export async function LevelProgression({ currentBelt }: { currentBelt: BeltLevelDetails }) {
  const [t, format, beltColors] = await Promise.all([
    getExtracted(),
    getFormatter(),
    getBeltColors(),
  ]);

  const currentIndex = BELT_COLORS_ORDER.indexOf(currentBelt.color);
  const belt = beltColors[currentIndex];

  if (!belt) {
    return null;
  }

  const nextBelt = beltColors.find((option) => option.key === currentBelt.nextBelt?.color);

  return (
    <>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <BigQuantity className="text-5xl">
            {t({
              description:
                "The learner's level inside their belt, from 1 to 10, then the belt, as in “4 Yellow belt”. It heads the Level page as a big number.",
              message: "{level} {belt}",
              values: { belt: belt.label, level: String(currentBelt.level) },
            })}
          </BigQuantity>

          <p className="text-brain-text font-mono text-sm font-medium tabular-nums">
            {t({
              description:
                "The learner's Brain Power atop the Level page, with the unit's short form, such as “4,340 BP”.",
              message: "{points} BP",
              values: { points: formatWholeNumber({ format, value: currentBelt.totalBrainPower }) },
            })}
          </p>
        </div>

        <BeltDrawing
          belt={belt}
          level={currentBelt.level}
          share={
            currentBelt.isMaxLevel
              ? undefined
              : currentBelt.progressInLevel / currentBelt.bpPerLevel
          }
        />
      </div>

      <NextStep level={currentBelt} nextBelt={nextBelt} />

      <PageSection aria-labelledby="level-belts">
        <PageSectionHeader>
          <PageSectionTitle id="level-belts">{t("Belts")}</PageSectionTitle>
          {currentBelt.nextBelt && nextBelt && (
            <PageSectionDetail>
              {t({
                description:
                  "Where the next belt starts, with the belt's short name and the unit's short form, such as “Orange at 7,500 BP”.",
                message:
                  "{color, select, white {White} yellow {Yellow} orange {Orange} green {Green} blue {Blue} purple {Purple} brown {Brown} red {Red} gray {Gray} black {Black} other {Next}} at {points} BP",
                values: {
                  color: nextBelt.key,
                  points: formatWholeNumber({
                    format,
                    value: currentBelt.nextBelt.startBrainPower,
                  }),
                },
              })}
            </PageSectionDetail>
          )}
        </PageSectionHeader>
        <BeltRack beltColors={beltColors} currentIndex={currentIndex} />
      </PageSection>
    </>
  );
}

export function LevelProgressionSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-14 w-full rounded-lg md:h-16" />
      </div>
      <Skeleton className="h-10 w-full" />
      <div className="flex">
        {BELT_COLORS_ORDER.map((color) => (
          <div className="flex min-w-0 flex-1 justify-center" key={color}>
            <Skeleton className="h-6.5 w-full max-w-8 rounded-md md:h-9.5 md:max-w-13" />
          </div>
        ))}
      </div>
    </>
  );
}
