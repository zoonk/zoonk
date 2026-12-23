import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { InstrumentPosition } from "../_components/instruments/instrument-position";
import { isSounded } from "./play-sequence";
import { StepChip } from "./step-chip";
import { StepName } from "./step-name";
import { type StepState } from "./step-state";
import { useStepName } from "./use-step-name";

const STRIP_STEPS = 5;
const STEPS_BEFORE = 2;
const RISE_CQI = 3;

const NAME_SIZE: CSSPropertiesWithVariables = { "--step-name": "34cqi" };

const NAME_BESIDE_SIZE: CSSPropertiesWithVariables = {
  "--step-name": "34cqi",
  "--step-name-room": "48cqi",
};

function stateOf(place: number, now: number): StepState {
  if (place === now) {
    return "now";
  }

  return place < now ? "heard" : "ahead";
}

/**
 * A set's screen standing still, drawn on the server with no script: the note's name over where it's
 * played. It fills its box's width, and every size follows it.
 */
export function PlayPicture({
  heard,
  score,
}: {
  /** Adds the notes around this one, with this many before it already played. A singer's always show. */
  heard?: number;
  score: PlayScore;
}) {
  const steps = (score.parts[0]?.steps ?? []).filter((step) => isSounded(step));
  const nameOf = useStepName({ steps });
  const now = heard ?? 0;
  const step = steps[now];

  if (!step) {
    return null;
  }

  const { drawing } = score.instrument;
  const isBeside = drawing.kind === "holes";
  const from = Math.max(0, now - STEPS_BEFORE);
  const strip = steps.slice(from, from + STRIP_STEPS);

  const heights = strip.map(({ position }) =>
    position.kind === "height" ? position.semitones : 0,
  );

  const lowest = Math.min(...heights);

  return (
    <div
      aria-hidden="true"
      className="text-foreground @container"
      data-slot="play-picture"
      dir="ltr"
    >
      <div
        className={cn(
          "flex items-center justify-center gap-[7cqi]",
          isBeside ? "h-[84cqi]" : "flex-col",
        )}
      >
        <div style={isBeside ? NAME_BESIDE_SIZE : NAME_SIZE}>
          <StepName name={nameOf(step)} />
        </div>
        {drawing.kind !== "height" && (
          <div className={cn("flex min-h-0 flex-col", isBeside ? "h-full w-2/5" : "w-full")}>
            <InstrumentPosition
              drawing={drawing}
              position={step.position}
              positions={steps.map((item) => item.position)}
            />
          </div>
        )}
      </div>

      {(heard !== undefined || drawing.kind === "height") && (
        <div className="mt-[7cqi] flex items-end gap-[1.5cqi]">
          {strip.map((item, index) => {
            const place = from + index;

            return (
              <StepChip
                className="h-[14cqi] min-w-0 basis-0 rounded-[3.5cqi]"
                key={place}
                name={nameOf(item)}
                state={stateOf(place, now)}
                style={{
                  flexGrow: item.beats,
                  fontSize: "5.5cqi",
                  marginBottom: `${((heights[index] ?? 0) - lowest) * RISE_CQI}cqi`,
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
