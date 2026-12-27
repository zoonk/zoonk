import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { inputReadByStep } from "@zoonk/core/library/activities/programs/program-input";

type TraceValue = string | number | boolean;
type TraceStep = { line: number; values: readonly { name: string; value: TraceValue }[] };
type Pause = { step: number };

export type WatchedValue = {
  changed: boolean;
  name: string;
  previous: string | null;
  value: string | null;
};

function valueAt(trace: readonly TraceStep[], name: string, step: number): string | null {
  const known = trace
    .slice(0, step + 1)
    .flatMap((item) => item.values.filter((entry) => entry.name === name));

  const last = known.at(-1);
  return last === undefined ? null : String(last.value);
}

export function watchedValues({
  step,
  trace,
  watch,
}: {
  step: number;
  trace: readonly TraceStep[];
  watch: readonly string[];
}): WatchedValue[] {
  return watch.map((name) => {
    const value = step < 0 ? null : valueAt(trace, name, step);
    const previous = step < 1 ? null : valueAt(trace, name, step - 1);
    return { changed: previous !== null && value !== previous, name, previous, value };
  });
}

/** Opens before the first line when that line asks a question or reads input, so the learner sees it run. */
export function firstStep({
  code,
  input,
  language,
  pauses,
  trace,
}: {
  code: string;
  input?: readonly string[];
  language: "javascript" | "python";
  pauses: readonly Pause[];
  trace: readonly TraceStep[];
}): number {
  const asksFirst = pauses.some((pause) => pause.step === 0);
  const firstReads = inputReadByStep({ code, input, language, trace })[0] ?? 0;
  return asksFirst || firstReads > 0 ? -1 : 0;
}

export function blockingPause<TPause extends Pause>({
  pauses,
  predictions,
  step,
}: {
  pauses: readonly TPause[];
  predictions: Readonly<Record<string, string>>;
  step: number;
}): { index: number; pause: TPause } | null {
  const index = pauses.findIndex(
    (pause, position) => pause.step === step + 1 && predictions[String(position)] === undefined,
  );

  const pause = pauses[index];
  return pause ? { index, pause } : null;
}

type Prediction = {
  options: readonly { id: string; text: string }[];
  step: number;
  variable: string;
};

/** Whether an option of a prediction is the value the run gives. */
export function isRightOption({
  fields,
  optionId,
  pause,
}: {
  fields: { trace: readonly TraceStep[] };
  optionId: string;
  pause: Prediction;
}): boolean {
  const traced = fields.trace[pause.step]?.values.find(({ name }) => name === pause.variable);
  const option = pause.options.find(({ id }) => id === optionId);
  return traced !== undefined && option?.text.trim() === String(traced.value);
}

export function tracerAnswer(
  pauses: readonly Pause[],
  predictions: Readonly<Record<string, string>>,
): Extract<ActivityAnswer, { kind: "assignment" }> | null {
  const keys = pauses.map((_, index) => String(index));

  if (keys.some((key) => predictions[key] === undefined)) {
    return null;
  }

  return {
    kind: "assignment",
    pairs: Object.fromEntries(keys.map((key) => [key, predictions[key] ?? ""])),
  };
}
