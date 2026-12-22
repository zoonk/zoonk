"use client";

import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { cn } from "@zoonk/ui/lib/utils";
import { InstrumentPosition } from "../_components/instruments/instrument-position";
import { BlockTrack } from "./block-track";
import { isSounded, partSequence } from "./play-sequence";
import { PlayStageBody, PlayStageFrame, SHORT_STAGE_CLASS } from "./play-stage";
import { StaffTrack } from "./staff-track";
import { StepName } from "./step-name";
import { SungTrack } from "./sung-track";
import { TabTrack } from "./tab-track";
import { type PlaySet } from "./use-play-set";
import { useStepName } from "./use-step-name";

type Part = PlayScore["parts"][number];

/** What to play now, where the hands go, and what comes next. */
export function StepView({
  isFlipped,
  part,
  score,
  set: { readPitch, snapshot },
}: {
  isFlipped: boolean;
  part: Part;
  score: PlayScore;
  set: PlaySet;
}) {
  const { ref, width } = useMeasuredWidth<HTMLDivElement>();
  const { drawing } = score.instrument;
  const nameOf = useStepName(part);
  const steps = partSequence(part);

  const sounded = steps.filter((item) => isSounded(item));

  // A rest keeps the note before it on the screen, for the hands to stay where they are.
  const played = steps.slice(0, snapshot.step + 1).filter((item) => isSounded(item));
  const step = played.at(-1) ?? sounded.at(0);

  if (!step) {
    return null;
  }

  return (
    <PlayStageFrame className={SHORT_STAGE_CLASS.frame}>
      <PlayStageBody className={SHORT_STAGE_CLASS.body} isBeside={drawing.kind === "holes"}>
        <StepName className={SHORT_STAGE_CLASS.name} name={nameOf(step)} />

        {drawing.kind === "height" ? (
          <div className={cn("min-h-0 w-full flex-1", SHORT_STAGE_CLASS.drawing)} ref={ref}>
            <SungTrack part={part} readPitch={readPitch} snapshot={snapshot} width={width} />
          </div>
        ) : (
          <div
            className={cn(
              "flex min-h-0 w-full shrink flex-col items-center justify-center",
              drawing.kind === "holes" && "h-full max-w-1/2",
              SHORT_STAGE_CLASS.drawing,
              snapshot.hint && "motion-safe:animate-pulse",
            )}
          >
            <InstrumentPosition
              drawing={drawing}
              hint={snapshot.hint?.midi}
              isFlipped={isFlipped}
              position={step.position}
              positions={sounded.map((item) => item.position)}
            />
          </div>
        )}
      </PlayStageBody>

      {drawing.kind !== "height" && (
        <div className={cn("min-w-0 shrink-0", SHORT_STAGE_CLASS.strip)} ref={ref}>
          <PartTrack part={part} score={score} snapshot={snapshot} width={width} />
        </div>
      )}
    </PlayStageFrame>
  );
}

function PartTrack({
  part,
  score,
  ...props
}: {
  part: Part;
  score: PlayScore;
  snapshot: PlaySet["snapshot"];
  width: number;
}) {
  const { drawing } = score.instrument;

  if (part.view === "tab" && drawing.kind === "frets") {
    return <TabTrack part={part} strings={drawing.strings.length} {...props} />;
  }

  return part.view === "staff" ? (
    <StaffTrack part={part} {...props} />
  ) : (
    <BlockTrack part={part} {...props} />
  );
}
