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

type MeterSize = "band" | "header";

const PLATES_CLASS: Readonly<Record<MeterSize, string>> = {
  band: "h-5 gap-1 [@media(height<36em)]:h-3",
  header: "h-2 gap-[3px]",
};

const RING_CLASS: Readonly<Record<MeterSize, string>> = {
  band: "size-5 ring-2 [@media(height<36em)]:size-3",
  header: "size-2 ring-[1.5px]",
};

/**
 * His shield as plates: one breaks for each right answer, and `beat` slams the newest one in. A
 * screen reader gets it as a meter, once: a second drawing of the same count is `aria-hidden`.
 */
export function TricksterShieldPlates({
  beat = null,
  broken,
  className,
  segments,
  size = "header",
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  beat?: DuelBeat | null;
  broken: number;
  segments: number;
  size?: MeterSize;
}) {
  const t = useExtracted("tricksterShield");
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
      className={cn("flex", PLATES_CLASS[size], className)}
      data-slot="trickster-shield-plates"
      role="meter"
      {...props}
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
 * The misses that lose the duel, as rings: one fills for each miss, `beat` lands the newest, and
 * the duel is his when the last one fills.
 */
export function TricksterShieldRings({
  beat = null,
  chances,
  className,
  misses,
  size = "header",
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  beat?: DuelBeat | null;
  chances: number;
  misses: number;
  size?: MeterSize;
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
      className={cn("flex shrink-0 items-center gap-1", className)}
      data-slot="trickster-shield-rings"
      role="meter"
      {...props}
    >
      {Array.from({ length: chances }, (_, index) => (
        <span
          aria-hidden="true"
          className={cn("ring-foreground/20 flex rounded-full ring-inset", RING_CLASS[size])}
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

      <TricksterShieldPlates beat={beat} broken={broken} className="flex-1" segments={segments} />
      <TricksterShieldRings beat={beat} chances={chances} misses={misses} />

      {(won || lost) && (
        <span className="sr-only">
          {won
            ? t("You won")
            : t({
                description:
                  "Said when the learner lost a quiz duel to a character called the Trickster. Don't give the Trickster a gender where your language can avoid it.",
                message: "The Trickster won",
              })}
        </span>
      )}
    </div>
  );
}
