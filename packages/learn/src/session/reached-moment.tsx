"use client";

import { useCelebration } from "@zoonk/ui/hooks/use-celebration";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { BELT_COLORS_ORDER, LEVELS_PER_COLOR } from "@zoonk/utils/belt-level";
import { useExtracted } from "next-intl";
import { BeltBadge } from "../_components/belt-badge";
import { BeltTicks } from "../_components/belt-ticks";
import { StepRow, StepRows } from "../_components/step-card";
import { useBeltName, useBeltStep } from "../_utils/use-belt-name";
import { type StudyMomentView } from "./session-types";

type Reached = StudyMomentView["reached"];

type RowMotion = { delayMs: number } | null;

function ReachedRow({
  bar,
  detail,
  mark,
  slot,
  title,
}: {
  bar: React.ReactNode;
  detail: string | null;
  mark: React.ReactNode;
  slot: string;
  title: string;
}) {
  return (
    <StepRow className="flex-col items-stretch gap-2" data-slot={slot}>
      <span className="flex items-center gap-3">
        {mark}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-semibold text-balance">{title}</span>
          {detail && <span className="text-muted-foreground text-xs">{detail}</span>}
        </span>
      </span>
      {bar}
    </StepRow>
  );
}

/** Which belt comes next: it starts after this belt's last number. */
function useNextBeltLine() {
  const t = useExtracted();
  const beltName = useBeltName();

  function describe({ color }: NonNullable<Reached["level"]>): string | null {
    const next = BELT_COLORS_ORDER[BELT_COLORS_ORDER.indexOf(color) + 1];

    if (!next) {
      return null;
    }

    return t({
      description:
        'Under a level and its belt, such as "White belt, level 4": which belt comes next. {next} is a belt\'s name, such as "Yellow belt"; {count} is a belt\'s last level, 10.',
      message: "{next} comes after level {count}",
      values: { count: String(LEVELS_PER_COLOR), next: beltName(next) },
    });
  }

  return describe;
}

function BeltReached({
  level,
  motion,
}: {
  level: NonNullable<Reached["level"]>;
  motion: RowMotion;
}) {
  const beltStep = useBeltStep();
  const nextBeltLine = useNextBeltLine();

  return (
    <ReachedRow
      bar={
        <BeltTicks
          color={level.color}
          delayMs={motion?.delayMs}
          filling={motion ? 1 : 0}
          level={level.level}
        />
      }
      detail={nextBeltLine(level)}
      mark={<BeltBadge arrives={motion} color={level.color} level={level.level} />}
      slot="reached-belt"
      title={beltStep(level)}
    />
  );
}

/** The belt's new number. */
export function ReachedMoment({ reached }: { reached: Reached }) {
  const celebrate = useCelebration();
  const motion = celebrate ? { delayMs: BEAT_MS } : null;

  return (
    <StepRows data-slot="reached-moment">
      {reached.level && <BeltReached level={reached.level} motion={motion} />}
    </StepRows>
  );
}
