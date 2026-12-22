import { type NumericDomain } from "@zoonk/utils/plot-scale";
import { isMultiple } from "./control-grid";
import { type Distribution, type Interval } from "./templates/probability-data";

type Fields = { distribution: Distribution; handles: Interval; target: Interval };

const NORMAL_REACH = 3.5;
const UNIFORM_MARGIN = 0.25;

const MIN_POSITIONS = 20;
const MAX_POSITIONS = 1000;
/* oxlint-disable-next-line no-magic-numbers -- Round step multipliers, largest first. */
const STEP_MULTIPLIERS = [5, 2, 1] as const;

const SD_TICKS = 3;

export function distributionDomain({
  distribution,
  handles,
  target,
}: {
  distribution: Distribution;
  handles: Interval;
  target: Interval;
}): NumericDomain {
  const [low, high] =
    distribution.kind === "normal"
      ? [
          distribution.mean - NORMAL_REACH * distribution.sd,
          distribution.mean + NORMAL_REACH * distribution.sd,
        ]
      : [
          distribution.min - (distribution.max - distribution.min) * UNIFORM_MARGIN,
          distribution.max + (distribution.max - distribution.min) * UNIFORM_MARGIN,
        ];

  return [Math.min(low, handles.from, target.from), Math.max(high, handles.to, target.to)];
}

function fitsAll(values: readonly number[], step: number): boolean {
  return values.every((value) => isMultiple(value, step));
}

function candidateSteps(span: number): number[] {
  const top = Math.floor(Math.log10(span));

  return Array.from({ length: 5 }, (_, index) => 10 ** (top - index))
    .flatMap((power) => STEP_MULTIPLIERS.map((multiplier) => multiplier * power))
    .filter((step) => span / step >= MIN_POSITIONS && span / step <= MAX_POSITIONS);
}

export function landmarks(distribution: Distribution): number[] {
  if (distribution.kind === "uniform") {
    return [distribution.min, distribution.max];
  }

  return Array.from(
    { length: 2 * SD_TICKS + 1 },
    (_, index) => distribution.mean + (index - SD_TICKS) * distribution.sd,
  );
}

export function handleStep({
  distribution,
  domain,
  handles,
  target,
}: {
  distribution: Distribution;
  domain: NumericDomain;
  handles: Interval;
  target: Interval;
}): number {
  const candidates = candidateSteps(domain[1] - domain[0]);
  const required = [target.from, target.to];
  const preferred = [...required, handles.from, handles.to, ...landmarks(distribution)];

  return (
    candidates.find((step) => fitsAll(preferred, step)) ??
    candidates.find((step) => fitsAll(required, step)) ??
    candidates.at(-1) ??
    (domain[1] - domain[0]) / MIN_POSITIONS
  );
}

export function snapDomain(domain: NumericDomain, step: number): NumericDomain {
  return [Math.floor(domain[0] / step) * step, Math.ceil(domain[1] / step) * step];
}

export function canSetInterval(fields: Fields, { from, to }: Interval) {
  const domain = distributionDomain(fields);
  const step = handleStep({ ...fields, domain });
  const [min, max] = snapDomain(domain, step);
  return from >= min && to <= max && from < to && fitsAll([from, to], step);
}
