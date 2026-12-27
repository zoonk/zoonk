"use client";

import {
  rhythmHitSteps,
  rhythmStepMs,
  rhythmTapTimes,
} from "@zoonk/core/library/activities/templates/_utils/music";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { expectedInteraction } from "../_utils/activity-expected";
import { type ActivityRendererProps } from "../activity-renderer";
import { RhythmControls, RhythmStatus } from "./rhythm-controls";
import { RhythmDelayCalibration } from "./rhythm-delay-calibration";
import { RhythmFeedback } from "./rhythm-feedback";
import { RhythmGrid } from "./rhythm-grid";
import { rhythmResults } from "./rhythm-results";
import { RhythmTapPad } from "./rhythm-tap-pad";
import { useDeviceDelay } from "./use-device-delay";
import { useRhythmRun } from "./use-rhythm-run";
import { useSpaceToTap } from "./use-space-to-tap";

type RhythmTapperProps = ActivityRendererProps<"rhythmTapper">;

function tapResults({
  deviceDelayMs,
  expected,
  fields,
  taps,
}: {
  deviceDelayMs?: number;
  expected: RhythmTapperProps["expected"];
  fields: RhythmTapperProps["content"]["fields"];
  taps: readonly number[];
}) {
  const expectedMs = expectedInteraction(expected, "rhythm")?.tapTimesMs ?? rhythmTapTimes(fields);

  return rhythmResults({
    beatMs: rhythmStepMs(fields) * fields.stepsPerBeat,
    deviceDelayMs,
    expectedMs,
    tapsMs: taps,
    toleranceMs: fields.toleranceMs,
  });
}

function RhythmTapperRun({
  deviceDelayMs,
  onCalibrate,
  props,
}: {
  deviceDelayMs?: number;
  onCalibrate: () => void;
  props: RhythmTapperProps;
}) {
  const t = useExtracted();
  const { answer, content, expected, labelId, onAnswerChange, phase } = props;
  const { fields } = content;
  const isChecked = phase === "checked";
  const padRef = useRef<HTMLButtonElement>(null);

  const run = useRhythmRun({
    fields,
    onFinish: (taps) =>
      onAnswerChange(
        taps.length > 0
          ? {
              kind: "rhythm",
              tapTimesMs: taps,
              ...(deviceDelayMs === undefined ? {} : { deviceDelayMs }),
            }
          : null,
      ),
  });

  const isRunning = run.phase === "countIn" || run.phase === "tapping";
  const isBusy = isRunning || run.phase === "listening";
  const saved = (run.phase === "idle" || run.phase === "done") && answer?.kind === "rhythm";

  const results = saved
    ? tapResults({ deviceDelayMs: answer.deviceDelayMs, expected, fields, taps: answer.tapTimesMs })
    : null;

  useSpaceToTap({ enabled: isRunning && !isChecked, onTap: run.tap });

  async function startTapping() {
    onAnswerChange(null);
    await run.start("tap");
    padRef.current?.focus();
  }

  const hits = rhythmHitSteps(fields.pattern).map((step) => String(step + 1));

  return (
    <ActivityCanvas className="gap-4" labelId={labelId}>
      <RhythmStatus
        round={run.phase === "tapping" && run.position ? run.position.round + 1 : null}
        rounds={fields.rounds}
        tempo={fields.tempo}
      />

      <RhythmGrid
        pattern={fields.pattern}
        position={run.position}
        results={results?.hits ?? null}
        rounds={fields.rounds}
        stepsPerBeat={fields.stepsPerBeat}
      />

      <div className="min-h-10">
        {results && <RhythmFeedback extraTaps={results.extraTaps} hits={results.hits} />}
      </div>

      {/* Checked, the pad and what's under it keep their room, so the count above them holds still. */}
      <div className={cn("flex flex-col gap-4", isChecked && "invisible")} inert={isChecked}>
        <RhythmTapPad
          isActive={isRunning}
          isCountingIn={run.phase === "countIn"}
          onTap={run.tap}
          ref={padRef}
        />

        <div className={cn(isBusy && "invisible")} inert={isBusy}>
          <RhythmControls
            hasTried={saved}
            onCalibrate={onCalibrate}
            onListen={() => void run.start("listen")}
            onStart={() => void startTapping()}
          />
        </div>
      </div>

      {!isChecked && answer === null && (
        <ActivityBarAction disabled={isBusy} onPress={() => void startTapping()}>
          {t("Start tapping")}
        </ActivityBarAction>
      )}

      <ActivityTextAlternative>
        {t(
          "A rhythm of {length} steps with a beat every {perBeat}. Tap on steps {hits}, over a click on every beat.",
          {
            hits: hits.join(", "),
            length: String(fields.pattern.length),
            perBeat: String(fields.stepsPerBeat),
          },
        )}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}

export function RhythmTapperActivity(props: RhythmTapperProps) {
  if (props.preview) {
    const { pattern, rounds, stepsPerBeat } = props.content.fields;

    return (
      <RhythmGrid
        pattern={pattern}
        position={null}
        results={null}
        rounds={rounds}
        stepsPerBeat={stepsPerBeat}
      />
    );
  }

  return <RhythmExercise {...props} />;
}

function RhythmExercise(props: RhythmTapperProps) {
  const device = useDeviceDelay();
  const [isCalibrating, setIsCalibrating] = useState(false);
  const isChecked = props.phase === "checked";
  const needsFirstCalibration = device.delay.status === "unset" && props.answer?.kind !== "rhythm";

  if (!isChecked && (isCalibrating || needsFirstCalibration)) {
    return (
      <ActivityCanvas className="gap-4" labelId={props.labelId}>
        <RhythmDelayCalibration
          onDone={(delayMs) => {
            device.save(delayMs);
            setIsCalibrating(false);
          }}
          onSkip={() => {
            device.skip();
            setIsCalibrating(false);
          }}
        />
      </ActivityCanvas>
    );
  }

  return (
    <RhythmTapperRun
      deviceDelayMs={device.delay.status === "set" ? device.delay.delayMs : undefined}
      onCalibrate={() => {
        props.onAnswerChange(null);
        setIsCalibrating(true);
      }}
      props={props}
    />
  );
}
