"use client";

import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  ACTIVITY_BOX_CLASS,
  ActivityCanvas,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ActivityCheckQuestion } from "../_components/activity-check-question";
import { ActivitySelectGrid, ActivitySelectGridItem } from "../_components/activity-select-grid";
import { expectedInteraction } from "../_utils/activity-expected";
import { type ActivityRendererProps } from "../activity-renderer";
import { TracerCode, TracerControls, TracerPredictionLog, TracerVariables } from "./tracer-parts";
import { optionResult, predictionResults } from "./tracer-predictions";
import {
  blockingPause,
  firstStep,
  tracerAnswer,
  upcomingPause,
  watchedValues,
} from "./tracer-steps";

type CodeTracerProps = ActivityRendererProps<"codeTracer">;
type Fields = CodeTracerProps["content"]["fields"];
type Pause = Fields["pauses"][number];

const SHORT_OPTION_LENGTH = 8;

function optionColumns(options: Pause["options"]): 1 | 2 | 3 {
  if (options.some((option) => option.text.length > SHORT_OPTION_LENGTH)) {
    return 1;
  }

  return options.length === 3 ? 3 : 2;
}

/** A hint that leaves at a check keeps its room, so the predictions under it stay put. */
function RunHint({
  asksAhead,
  isExploring,
  isHeld,
  isLastStep,
}: {
  asksAhead: boolean;
  isExploring: boolean;
  isHeld: boolean;
  isLastStep: boolean;
}) {
  const t = useExtracted();
  const className = cn("text-muted-foreground text-xs", isHeld && "invisible");

  if (!isLastStep) {
    return asksAhead && <p className={className}>{t("We'll stop for you to predict a value.")}</p>;
  }

  return (
    <p className={className}>
      {isExploring
        ? t("That's the whole run.")
        : t("That's the whole run. Check your predictions when you're ready.")}
    </p>
  );
}

/** A screen opened again already checked shows the trace as it ended. */
function openingStep({
  fields,
  isChecked,
}: {
  fields: CodeTracerProps["content"]["fields"];
  isChecked: boolean;
}): number {
  return isChecked ? fields.trace.length - 1 : firstStep(fields.pauses);
}

export function CodeTracerActivity({
  answer,
  content,
  expected,
  labelId,
  onAnswerChange,
  phase,
}: CodeTracerProps) {
  const t = useExtracted();
  const spoken = useSpokenText();
  const { fields } = content;
  const isChecked = phase === "checked";
  const isExploring = phase === "explore";
  const space = useSentenceSpace();
  const asksNothing = isChecked || isExploring;
  const start = firstStep(fields.pauses);
  const lastStep = fields.trace.length - 1;
  const [step, setStep] = useState(() => openingStep({ fields, isChecked }));
  const [furthest, setFurthest] = useState(() => openingStep({ fields, isChecked }));

  const [predictions, setPredictions] = useState<Record<string, string>>(() =>
    answer?.kind === "assignment" ? answer.pairs : {},
  );

  const expectedPairs = expectedInteraction(expected, "assignment")?.pairs ?? null;
  const blocking = asksNothing ? null : blockingPause({ pauses: fields.pauses, predictions, step });
  const upcoming = isExploring ? null : upcomingPause({ pauses: fields.pauses, predictions, step });
  const isRevealed = (pause: Pause) => furthest >= pause.step;
  const asked = upcoming && !isRevealed(upcoming.pause) ? upcoming : null;
  const values = watchedValues({ step, trace: fields.trace, watch: fields.watch });

  function goTo(next: number) {
    setStep(next);
    setFurthest((current) => Math.max(current, next));
  }

  function predict(index: number, optionId: string) {
    const next = { ...predictions, [String(index)]: optionId };
    setPredictions(next);
    onAnswerChange(tracerAnswer(fields.pauses, next));
  }

  const revealed = predictionResults({ expected: expectedPairs, fields, predictions }).filter(
    (result) => isRevealed(result.pause),
  );

  const askedResult = (optionId: string) => {
    if (!isChecked || !asked) {
      return null;
    }

    if (optionResult({ asked, expectedPairs, fields, optionId }) === "right") {
      return "correct";
    }

    return predictions[String(asked.index)] === optionId ? "incorrect" : null;
  };

  const position =
    step < 0
      ? t("Before the first line")
      : t("Step {current} of {total}", { current: String(step + 1), total: String(lastStep + 1) });

  return (
    <ActivityCanvas className="gap-3" labelId={labelId}>
      <TracerVariables values={values} />

      <div className={cn(ACTIVITY_BOX_CLASS, "flex flex-col gap-1 px-2 pt-2 pb-2.5")}>
        <TracerControls
          canGoBack={step > start}
          canGoForward={step < lastStep && !blocking}
          label={position}
          onBack={() => goTo(step - 1)}
          onForward={() => goTo(step + 1)}
        />

        <TracerCode
          code={fields.code}
          currentLine={fields.trace[step]?.line ?? null}
          language={fields.language}
        />
      </div>

      {asked && (
        <div className="flex flex-col gap-2 pt-1" data-slot="code-tracer-prediction">
          <ActivityCheckQuestion>{asked.pause.question}</ActivityCheckQuestion>

          <ActivitySelectGrid
            className="font-mono"
            columns={optionColumns(asked.pause.options)}
            label={spoken.blocks(asked.pause.question)}
          >
            {asked.pause.options.map((option) => (
              <ActivitySelectGridItem
                disabled={isChecked}
                isSelected={predictions[String(asked.index)] === option.id}
                key={option.id}
                onToggle={() => predict(asked.index, option.id)}
                resultState={askedResult(option.id)}
              >
                {option.text}
              </ActivitySelectGridItem>
            ))}
          </ActivitySelectGrid>

          <p className={cn("text-muted-foreground text-xs", isChecked && "invisible")}>
            {predictions[String(asked.index)] === undefined
              ? t("Predict first. Then step forward to see what happens.")
              : t("Step forward to see if you're right.")}
          </p>
        </div>
      )}

      {!asked && (
        <RunHint
          asksAhead={!asksNothing && tracerAnswer(fields.pauses, predictions) === null}
          isExploring={isExploring}
          isHeld={isChecked}
          isLastStep={step >= lastStep}
        />
      )}

      <TracerPredictionLog results={revealed} />

      <ActivityTextAlternative>
        {position}{" "}
        {[
          step >= 0 && t("Line {line} ran.", { line: String(fields.trace[step]?.line ?? "") }),
          values
            .map((item) =>
              item.value === null
                ? null
                : t("{name} is {value}", { name: item.name, value: item.value }),
            )
            .filter(Boolean)
            .join(", "),
        ]
          .filter(Boolean)
          .join(space)}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
