/* oxlint-disable-next-line no-magic-numbers -- Steps a learner can land on, largest first. */
const ANGLE_STEPS = [5, 1] as const;
const FINE_STEP = 0.5;
const MULTIPLE_SLACK = 1e-3;

function nearAngleStep(value: number, step: number): boolean {
  const ratio = value / step;
  return Math.abs(ratio - Math.round(ratio)) < MULTIPLE_SLACK;
}

export function angleStep(anglesInDegrees: readonly number[]): number {
  return (
    ANGLE_STEPS.find((step) => anglesInDegrees.every((angle) => nearAngleStep(angle, step))) ??
    FINE_STEP
  );
}
