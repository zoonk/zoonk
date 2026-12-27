"use client";

import { Button } from "@zoonk/ui/components/button";
import { Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { InstrumentPosition } from "../_components/instruments/instrument-position";
import { usePositionWords } from "../_components/instruments/use-position-words";
import { type ActivityRendererProps } from "../activity-renderer";
import { useLeftHanded } from "./left-handed";
import { type SoundedStep, isSameStep, isSounded, stepMidis } from "./play-sequence";
import { StepChip } from "./step-chip";
import { useInstrumentSound } from "./use-instrument-sound";
import { useSpokenStepName, useStepName } from "./use-step-name";

const HEAR_MS = 1600;
const RISE_REM = 0.75;

type Score = NonNullable<ActivityRendererProps<"play">["score"]>;

function NewThing({ labelId, score }: { labelId: string; score: Score }) {
  const t = useExtracted();
  const { drawing, id } = score.instrument;
  const sound = useInstrumentSound(id);
  const { isOn: isFlipped } = useLeftHanded();
  const [picked, setPicked] = useState(0);

  const sounded = score.parts.flatMap((part) => part.steps.filter((step) => isSounded(step)));

  const steps = sounded.filter(
    (step, index) => sounded.findIndex((item) => isSameStep(item, step)) === index,
  );

  const nameOf = useStepName({ steps });
  const spokenNameOf = useSpokenStepName({ steps });
  const positionOf = usePositionWords(drawing);
  const step = steps[picked];

  const lowest = Math.min(
    ...steps.map((item) => (item.position.kind === "height" ? item.position.semitones : 0)),
  );

  /** A singer's notes climb as the voice does. */
  const riseOf = (item: SoundedStep) =>
    item.position.kind === "height" ? item.position.semitones - lowest : 0;

  if (!step) {
    return null;
  }

  async function hear(index: number) {
    const next = steps[index];
    setPicked(index);
    sound.stop();
    const isOpen = await sound.open();

    if (next && isOpen) {
      sound.play([{ inMs: 0, lastsMs: HEAR_MS, midis: stepMidis(next) }]);
    }
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <ActivityTextAlternative>
        {[spokenNameOf(step), positionOf(step)].filter(Boolean).join(". ")}
      </ActivityTextAlternative>

      <div className="flex items-center justify-between gap-3">
        <p aria-hidden="true" className="text-readout leading-none font-semibold">
          {nameOf(step)}
        </p>
        <Button onClick={() => void hear(picked)} size="lg" variant="outline">
          <Volume2Icon aria-hidden="true" />
          {t("Hear it")}
        </Button>
      </div>

      {drawing.kind !== "height" && (
        <div className="mx-auto flex max-h-80 w-full max-w-lg justify-center">
          <InstrumentPosition
            drawing={drawing}
            isFlipped={isFlipped}
            position={step.position}
            positions={steps.map((item) => item.position)}
          />
        </div>
      )}

      {steps.length > 1 && (
        <div className="flex flex-wrap items-end gap-2" dir="ltr">
          {steps.map((item, index) => (
            <button
              aria-label={spokenNameOf(item)}
              aria-pressed={index === picked}
              className="focus-visible:ring-ring/50 flex w-14 rounded-xl outline-none focus-visible:ring-[3px]"
              // oxlint-disable-next-line react/no-array-index-key -- A step is its place in the part.
              key={index}
              onClick={() => void hear(index)}
              style={{ marginBottom: `${riseOf(item) * RISE_REM}rem` }}
              type="button"
            >
              <StepChip
                className="bg-background h-12 w-full text-lg"
                name={nameOf(item)}
                state={index === picked ? "now" : "ahead"}
              />
            </button>
          ))}
        </div>
      )}
    </ActivityCanvas>
  );
}

/** The lesson's new note or chord, on the instrument, before the set asks for it. */
export function PlayExplore({ labelId, score }: ActivityRendererProps<"play">) {
  return score ? <NewThing labelId={labelId} score={score} /> : null;
}
