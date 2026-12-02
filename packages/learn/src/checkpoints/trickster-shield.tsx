"use client";

import { ProgressRoot } from "@zoonk/ui/components/progress";
import { Trickster } from "@zoonk/ui/components/trickster";
import { cn } from "@zoonk/ui/lib/utils";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { TASK_COLUMN_CLASS } from "../_components/task-layout";
import { useAppLocale } from "../_utils/locale";

/** What the answer just checked did to the duel: its one beat plays where it landed. */
export type DuelBeat = "block" | "hit";

/** A plate that slams in from above its size, a ring that lands from nothing. */
const SLAM_CLASS = "animate-settle [--settle-from:2.4]";

function ShieldMeter({
  beat = null,
  broken,
  className,
  segments,
}: {
  beat?: DuelBeat | null;
  broken: number;
  className?: string;
  segments: number;
}) {
  const t = useExtracted();
  const cracked = Math.min(broken, segments);

  return (
    <div
      aria-label={t("The Trickster's shield")}
      aria-valuemax={segments}
      aria-valuemin={0}
      aria-valuenow={cracked}
      aria-valuetext={t(
        "{cracked, plural, =0 {# of {segments} broken} one {# of {segments} broken} other {# of {segments} broken}}",
        { cracked, segments: String(segments) },
      )}
      className={cn("flex h-2 gap-[3px]", className)}
      data-slot="trickster-shield-plates"
      role="meter"
    >
      {Array.from({ length: segments }, (_, index) => (
        <span
          aria-hidden="true"
          className="bg-surface-3 rounded-meter flex min-w-0 flex-1"
          key={index}
        >
          {index < cracked && (
            <span
              className={cn(
                "bg-success rounded-meter flex-1",
                beat === "hit" && index === cracked - 1 && SLAM_CLASS,
              )}
              data-slot="trickster-shield-plate"
            />
          )}
        </span>
      ))}
    </div>
  );
}

/**
 * The misses the learner can afford, as rings: one fills for each miss, and the duel is his when
 * the last one does.
 */
function MissRings({
  beat,
  chances,
  misses,
}: {
  beat: DuelBeat | null;
  chances: number;
  misses: number;
}) {
  const t = useExtracted();
  const spent = Math.min(misses, chances);

  return (
    <span
      aria-label={t({
        description:
          "Name of a small meter in a duel against the Trickster: the wrong answers the learner has given, out of the number that loses the duel.",
        message: "Misses",
      })}
      aria-valuemax={chances}
      aria-valuemin={0}
      aria-valuenow={spent}
      className="flex shrink-0 items-center gap-1"
      data-slot="trickster-shield-rings"
      role="meter"
    >
      {Array.from({ length: chances }, (_, index) => (
        <span
          aria-hidden="true"
          className="ring-foreground/20 flex size-2 rounded-full ring-[1.5px] ring-inset"
          key={index}
        >
          {index < spent && (
            <span
              className={cn(
                "bg-destructive flex-1 rounded-full",
                beat === "block" && index === spent - 1 && "animate-settle [--settle-from:0]",
              )}
              data-slot="trickster-shield-miss"
            />
          )}
        </span>
      ))}
    </span>
  );
}

/**
 * A duel's header: the Trickster's face, his shield as plates (one breaks for each right answer),
 * and the misses the learner can afford as rings. `beat` is what the answer just checked did: a
 * hit slams its plate in, a block lands its ring. A screen reader gets the plates and the rings as
 * meters, and who won in words.
 */
export function TricksterShield({
  beat = null,
  broken,
  chances,
  className,
  held,
  label,
  misses,
  segments,
  value,
}: {
  beat?: DuelBeat | null;
  broken: number;
  /** The misses that lose the duel. */
  chances: number;
  className?: string;
  held: boolean;
  label: string;
  misses: number;
  segments: number;
  value: number;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const won = broken >= segments;
  const lost = !won && held;

  return (
    <div
      className={cn(TASK_COLUMN_CLASS, "flex items-center gap-3 pb-1", className)}
      data-slot="trickster-shield"
    >
      <ProgressRoot
        aria-label={label}
        className="sr-only"
        locale={getFormattingLocale(locale)}
        value={Math.min(100, Math.max(0, value))}
      />
      <Trickster className="size-7 shrink-0" view="face" />

      <ShieldMeter beat={beat} broken={broken} className="flex-1" segments={segments} />
      <MissRings beat={beat} chances={chances} misses={misses} />

      {(won || lost) && <span className="sr-only">{won ? t("You won") : t("He won")}</span>}
    </div>
  );
}

export function TricksterShieldPlates({ broken, segments }: { broken: number; segments: number }) {
  return <ShieldMeter broken={broken} segments={segments} />;
}
