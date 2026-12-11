import { type TraceStep, type TracedValue } from "./program-runs";

type TraceValue = boolean | number | string;
type WrittenStep = { line: number; values: readonly { name: string; value: TraceValue }[] };

type ShownValue = { listed: boolean; name: string; value: TraceValue };

function describeValue(value: TracedValue): string {
  return value.kind === "text" ? value.text : String(value.value);
}

function describeMismatchValue(value: TracedValue): string {
  return value.kind === "string" ? JSON.stringify(value.value) : describeValue(value);
}

function shownValues(trace: readonly WrittenStep[], watch: readonly string[]): ShownValue[][] {
  const initial: { known: ReadonlyMap<string, TraceValue>; shown: ShownValue[][] } = {
    known: new Map(),
    shown: [],
  };

  return trace.reduce((state, step) => {
    const values = step.values.filter((item) => watch.includes(item.name));
    const listed = new Set(values.map((item) => item.name));

    const known = new Map([
      ...state.known,
      ...values.map((item) => [item.name, item.value] as const),
    ]);

    const shown = [...known].map(([name, value]) => ({ listed: listed.has(name), name, value }));
    return { known, shown: [...state.shown, shown] };
  }, initial).shown;
}

function actualValue(event: TraceStep, watch: readonly string[], name: string) {
  return event.values[watch.indexOf(name)] ?? null;
}

function showsTruth(item: ShownValue, actual: TracedValue | null): boolean {
  return actual === null ? !item.listed : String(item.value) === describeValue(actual);
}

function stepMismatch({
  events,
  index,
  shown,
  step,
  watch,
}: {
  events: readonly TraceStep[];
  index: number;
  shown: readonly ShownValue[];
  step: WrittenStep;
  watch: readonly string[];
}): string {
  const where = `Step ${index + 1} is line ${step.line}`;
  const event = events.find((candidate) => candidate.line === step.line);

  if (!event) {
    return index === 0
      ? `${where}, but running the code never reaches line ${step.line}`
      : `${where}, but running the code, line ${step.line} doesn't run again after step ${index}`;
  }

  const wrong = shown.find((item) => !showsTruth(item, actualValue(event, watch, item.name)));

  if (!wrong) {
    return `${where}, but running the code doesn't reach it with these values`;
  }

  const actual = actualValue(event, watch, wrong.name);
  const kept = wrong.listed ? "" : " (kept from an earlier step, so list its new value here)";

  const real = actual ? `it's ${describeMismatchValue(actual)}` : `${wrong.name} doesn't exist yet`;

  return `${where} and shows ${wrong.name} = ${String(wrong.value)}${kept}, but running the code, ${real} there`;
}

export function inputLines(count: number): string {
  return count === 1 ? "1 input line" : `${count} input lines`;
}

function readMismatch({
  event,
  index,
  shown,
  step,
}: {
  event: TraceStep;
  index: number;
  shown: number;
  step: WrittenStep;
}): string {
  return `Step ${index + 1} is line ${step.line}, where running the code has read ${inputLines(event.read)}, but the steps up to it read ${inputLines(shown)}: the screen counts one line read for each input() or prompt() call on a listed step, so list every step that reads a line and read one line per call`;
}

/**
 * `reads` is how many input lines the screen shows as read after each step; a step matches a run's
 * line only when the run had read that many by then.
 */
export function findTraceMismatch({
  events,
  reads,
  trace,
  watch,
}: {
  events: readonly TraceStep[];
  reads: readonly number[];
  trace: readonly WrittenStep[];
  watch: readonly string[];
}): { index: number; message: string } | null {
  const shown = shownValues(trace, watch);

  const initial: { cursor: number; mismatch: { index: number; message: string } | null } = {
    cursor: 0,
    mismatch: null,
  };

  return trace.reduce((state, step, index) => {
    if (state.mismatch) {
      return state;
    }

    const stepShown = shown[index] ?? [];
    const read = reads[index] ?? 0;

    const reached = (event: TraceStep, position: number) =>
      position >= state.cursor &&
      event.line === step.line &&
      stepShown.every((item) => showsTruth(item, actualValue(event, watch, item.name)));

    const found = events.findIndex(
      (event, position) => reached(event, position) && event.read === read,
    );

    if (found !== -1) {
      return { cursor: found + 1, mismatch: null };
    }

    const readsOff = events.find((event, position) => reached(event, position));

    if (readsOff) {
      return {
        cursor: state.cursor,
        mismatch: { index, message: readMismatch({ event: readsOff, index, shown: read, step }) },
      };
    }

    const message = stepMismatch({
      events: events.slice(state.cursor),
      index,
      shown: stepShown,
      step,
      watch,
    });

    return { cursor: state.cursor, mismatch: { index, message } };
  }, initial).mismatch;
}
