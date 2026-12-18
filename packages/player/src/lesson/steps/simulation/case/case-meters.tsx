"use client";

import { type CaseMeterState } from "@zoonk/core/library/simulations/chapter-case-run";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDownIcon, ArrowUpIcon, ChevronsDownIcon, ChevronsUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_PANEL_CLASS } from "../../../../activities/_components/activity-canvas";

const BIG_METER_CHANGE = 25;
const METER_MAX = 100;

const METER_ICONS = {
  bigDown: ChevronsDownIcon,
  bigUp: ChevronsUpIcon,
  down: ArrowDownIcon,
  up: ArrowUpIcon,
} as const;

function getMeterMove(change: number): keyof typeof METER_ICONS {
  const isBig = Math.abs(change) >= BIG_METER_CHANGE;

  if (change > 0) {
    return isBig ? "bigUp" : "up";
  }

  return isBig ? "bigDown" : "down";
}

function MeterChange({ meter }: { meter: CaseMeterState }) {
  const t = useExtracted();
  const format = useFormatNumber();

  if (meter.change === 0) {
    return <span className="text-muted-foreground">{t("no change")}</span>;
  }

  const move = getMeterMove(meter.change);
  const Icon = METER_ICONS[move];
  const isGood = meter.change > 0 === (meter.goodWhen === "high");

  const words: Record<keyof typeof METER_ICONS, string> = {
    bigDown: t("much lower"),
    bigUp: t("much higher"),
    down: t("a bit lower"),
    up: t("a bit higher"),
  };

  return (
    <span
      className={cn(
        "flex items-center gap-1 font-medium",
        isGood ? "text-success-text" : "text-warning-text",
      )}
    >
      <Icon aria-hidden="true" className="size-4" />
      <span aria-hidden="true">{format(meter.change, { signed: true })}</span>
      <span className="sr-only">{words[move]}</span>
    </span>
  );
}

/** What one move did to each meter it changed. */
export function CaseEffectsView({
  fill,
  meters,
}: {
  fill: (text: string) => string;
  meters: CaseMeterState[];
}) {
  const moved = meters.filter((meter) => meter.change !== 0);

  if (moved.length === 0) {
    return null;
  }

  return (
    <li
      aria-hidden="true"
      className="grid grid-cols-[auto_auto] items-baseline justify-end gap-x-1.5 gap-y-1 text-xs"
      data-slot="challenge-effects"
    >
      {moved.map((meter) => (
        <span className="contents" key={meter.id}>
          <span className="text-muted-foreground text-end">{fill(meter.label)}</span>
          <span className="justify-self-end">
            <MeterChange meter={meter} />
          </span>
        </span>
      ))}
    </li>
  );
}

export function CaseMeters({
  fill,
  hasMoved,
  meters,
}: {
  fill: (text: string) => string;
  hasMoved: boolean;
  meters: CaseMeterState[];
}) {
  const t = useExtracted();
  const format = useFormatNumber();

  if (meters.length === 0) {
    return null;
  }

  return (
    <section
      aria-label={t("How the case is going")}
      aria-live="polite"
      className={cn(ACTIVITY_PANEL_CLASS, "flex w-full flex-col gap-3")}
      data-slot="challenge-meters"
    >
      {meters.map((meter) => (
        <div className="flex flex-col gap-1.5" key={meter.id}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-foreground">{fill(meter.label)}</span>
            <span className="flex items-baseline gap-2 tabular-nums">
              {format(meter.value)}
              {hasMoved && <MeterChange meter={meter} />}
            </span>
          </div>
          <Meter
            aria-hidden={false}
            aria-label={fill(meter.label)}
            aria-valuemax={METER_MAX}
            aria-valuemin={0}
            aria-valuenow={meter.value}
            className="w-full"
            role="meter"
          >
            <MeterFill
              className="bg-foreground/70 transition-[width] duration-500 motion-reduce:transition-none"
              share={meter.value / METER_MAX}
            />
          </Meter>
          <span className="sr-only">
            {meter.goodWhen === "high" ? t("higher is better") : t("lower is better")}
          </span>
        </div>
      ))}
    </section>
  );
}
