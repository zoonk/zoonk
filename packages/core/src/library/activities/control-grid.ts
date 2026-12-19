const MULTIPLE_SLACK = 1e-9;
export function isMultiple(value: number, step: number): boolean {
  const ratio = value / step;
  return Math.abs(ratio - Math.round(ratio)) < MULTIPLE_SLACK * Math.max(1, Math.abs(ratio));
}
