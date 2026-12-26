/** Decimals like 0.1 have no exact binary form: 5.95 / 0.1 is 59.49999999999999. */
const NOISE = 1e-9;
const DECIMALS = 6;
const HALF = 0.5;

const ROUND = {
  down: (steps: number) => Math.floor(steps + NOISE),
  nearest: (steps: number) => Math.floor(steps + HALF + NOISE),
  up: (steps: number) => Math.ceil(steps - NOISE),
};

export function roundToStep({
  rounding,
  step,
  value,
}: {
  rounding: keyof typeof ROUND;
  step: number;
  value: number;
}): number {
  return Number((ROUND[rounding](value / step) * step).toFixed(DECIMALS));
}
