"use client";

import { inputReadByStep } from "@zoonk/core/library/activities/programs/program-input";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { CodeListing } from "@zoonk/learn/code/code-listing";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { Button } from "@zoonk/ui/components/button";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { z } from "zod";
import { TryResult } from "../../lesson/feedback/try-result";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { ActivityBarAction } from "../_components/activity-bar-action";
import {
  ACTIVITY_BOX_CLASS,
  ActivityCanvas,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { ActivityCheckQuestion } from "../_components/activity-check-question";
import { ActivitySelectGrid, ActivitySelectGridItem } from "../_components/activity-select-grid";
import { usePracticeProgress } from "../_sandbox/practice-hints";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { TracerInput, TracerVariables } from "./tracer-parts";
import {
  blockingPause,
  firstStep,
  isRightOption,
  tracerAnswer,
  watchedValues,
} from "./tracer-steps";

const stepSchema = z.int();
const predictionsSchema = z.record(z.string(), z.string());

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

/** How many input lines were read before the step's line ran, and once it ran. */
function inputRead({ fields, step }: { fields: Fields; step: number }) {
  const lines = fields.input ?? [];

  if (lines.length === 0) {
    return null;
  }

  const reads = inputReadByStep(fields);
  return { lines, read: reads[step] ?? 0, readBefore: reads[step - 1] ?? 0 };
}

/** What each value is now, as words, with the line that just ran. */
function TracerTextAlternative({
  ran,
  values,
}: {
  ran: Fields["trace"][number] | undefined;
  values: ReturnType<typeof watchedValues>;
}) {
  const t = useExtracted();
  const space = useSentenceSpace();

  return (
    <ActivityTextAlternative aria-live="polite">
      {[
        ran ? t("Line {line} ran.", { line: String(ran.line) }) : t("Before the first line"),
        values
          .flatMap(({ name, value }) =>
            value === null ? [] : [t("{name} is {value}", { name, value })],
          )
          .join(", "),
      ]
        .filter(Boolean)
        .join(space)}
    </ActivityTextAlternative>
  );
}

/** What a line will do, asked before it runs: the right value runs it, and another says so. */
function Prediction({
  missed,
  onPick,
  pause,
}: {
  missed: string | null;
  onPick: (optionId: string) => void;
  pause: Pause;
}) {
  const spoken = useSpokenText();

  return (
    <div className="flex flex-col gap-2 pt-1" data-slot="code-tracer-prediction">
      <ActivityCheckQuestion>{pause.question}</ActivityCheckQuestion>

      <ActivitySelectGrid
        className="font-code"
        columns={optionColumns(pause.options)}
        label={spoken.blocks(pause.question)}
      >
        {pause.options.map((option) => (
          <ActivitySelectGridItem
            isSelected={missed === option.id}
            key={option.id}
            onToggle={() => onPick(option.id)}
            resultState={missed === option.id ? "incorrect" : null}
          >
            {option.text}
          </ActivitySelectGridItem>
        ))}
      </ActivitySelectGrid>
    </div>
  );
}

/**
 * A program run one line at a time. Each press runs the next line and shows what it changed; where
 * the lesson asks what a line will do, the learner says it and then sees it happen.
 */
export function CodeTracerActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: CodeTracerProps) {
  const t = useExtracted();
  const { onPick } = useAnswerFeel();
  const { soundsEnabled } = useLessonPlayerConfig();
  const { fields } = content;
  const isAnswering = phase === "answering";
  const start = firstStep(fields);
  const lastStep = fields.trace.length - 1;
  const check = useCheckWhenAnswered(answer);

  const [step, setStep] = usePracticeState("step", stepSchema, () =>
    phase === "checked" ? lastStep : start,
  );

  const [predictions, setPredictions] = usePracticeState<Record<string, string>>(
    "predictions",
    predictionsSchema,
    () => (answer?.kind === "assignment" ? answer.pairs : {}),
  );

  const [missed, setMissed] = useState<string | null>(null);
  usePracticeProgress(Object.keys(predictions).length, missed !== null);

  const asked = isAnswering ? blockingPause({ pauses: fields.pauses, predictions, step }) : null;
  const values = watchedValues({ step, trace: fields.trace, watch: fields.watch });
  const inputState = inputRead({ fields, step });

  // A question is about the line that comes next, so that's the one lit.
  const line = fields.trace[asked ? asked.pause.step : step]?.line;

  /** Runs up to a line. The program goes to its end, so its last values are seen before anything's judged. */
  function runTo(next: number, made = predictions) {
    setStep(next);
    const whole = isAnswering && next >= lastStep ? tracerAnswer(fields.pauses, made) : null;

    if (whole) {
      onAnswerChange(whole);
      check();
    }
  }

  function predict(optionId: string) {
    if (!asked) {
      return;
    }

    onPick();

    if (!isRightOption({ fields, optionId, pause: asked.pause })) {
      setMissed(optionId);
      playSound("miss", { silent: !soundsEnabled });
      return;
    }

    const next = { ...predictions, [String(asked.index)]: optionId };
    setMissed(null);
    setPredictions(next);

    if (!blockingPause({ pauses: fields.pauses, predictions: next, step })) {
      runTo(step + 1, next);
    }
  }

  const isAtEnd = step >= lastStep;

  return (
    <ActivityCanvas className="gap-3" labelId={labelId}>
      <div className={ACTIVITY_BOX_CLASS} data-slot="code-tracer-program">
        <div className="px-2 py-2.5">
          <CodeListing
            code={fields.code}
            label={t("Code")}
            language={fields.language}
            toneOf={(number) => (number === line ? "current" : "plain")}
          />
        </div>
        <TracerVariables values={values} />
      </div>

      {inputState && <TracerInput {...inputState} />}

      {asked && <Prediction missed={missed} onPick={predict} pause={asked.pause} />}

      {phase === "explore" && (
        <Button
          className="w-full"
          onClick={() => runTo(isAtEnd ? start : step + 1)}
          size="lg"
          variant="outline"
        >
          {isAtEnd ? t("Start over") : t("Next line")}
        </Button>
      )}

      {isAnswering && !asked && !isAtEnd && (
        <ActivityBarAction onPress={() => runTo(step + 1)} plays>
          {t("Next line")}
        </ActivityBarAction>
      )}

      {asked && missed && <TryResult line={content.practice?.hints.at(-1)?.text} />}

      <TracerTextAlternative ran={fields.trace[step]} values={values} />
    </ActivityCanvas>
  );
}
