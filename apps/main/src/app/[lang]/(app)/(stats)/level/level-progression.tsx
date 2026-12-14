import { type BeltColorOption, getBeltColors } from "@/lib/belt-colors";
import { type BeltLevelDetails } from "@zoonk/core/progress/get-belt-level";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { LevelBelt } from "@zoonk/ui/components/belt";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { BELT_COLORS_ORDER, LEVELS_PER_COLOR } from "@zoonk/utils/belt-level";
import { formatWholeNumber } from "@zoonk/utils/number";
import { getExtracted, getFormatter } from "next-intl/server";
import { BeltRack } from "./belt-rack";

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
            : t("Next level {level}", { level: String(level.level + 1) })}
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
                "[belt-readout] The learner's level inside their belt, from 1 to 10, then the belt, as in “4 Yellow belt”. It heads the Level page as a big number.",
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

        <LevelBelt
          className="w-full max-w-80 self-center"
          color={belt.key}
          level={currentBelt.level}
          marked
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
        <Skeleton className="aspect-300/136 w-full max-w-80 self-center rounded-lg" />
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
