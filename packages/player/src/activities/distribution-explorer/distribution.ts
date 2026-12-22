import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { landmarks } from "@zoonk/core/library/activities/distribution-controls";
import { exactFractionDigitsFor } from "@zoonk/utils/localized-number";
import { type NumericDomain, niceTicks } from "@zoonk/utils/plot-scale";

export {
  distributionDomain,
  handleStep,
  snapDomain,
} from "@zoonk/core/library/activities/distribution-controls";

type Fields = ActivityContentFor<"distributionExplorer">["fields"];
export type Distribution = Fields["distribution"];
export type Interval = Fields["handles"];

const SAMPLES = 120;
const EDGE_OFFSET = 1e-9;
const UNIFORM_TICKS = 4;
const TAIL_DIGITS = 2;

function densityAt(distribution: Distribution, value: number): number {
  if (distribution.kind === "uniform") {
    const inside = value >= distribution.min && value <= distribution.max;
    return inside ? 1 / (distribution.max - distribution.min) : 0;
  }

  const z = (value - distribution.mean) / distribution.sd;
  return Math.exp(-(z * z) / 2) / (distribution.sd * Math.sqrt(2 * Math.PI));
}

export function densityCurve(
  distribution: Distribution,
  [from, to]: NumericDomain,
): { x: number; y: number }[] {
  const edges =
    distribution.kind === "uniform"
      ? [distribution.min, distribution.max].filter((edge) => edge > from && edge < to)
      : [];

  const xs = [
    ...Array.from({ length: SAMPLES + 1 }, (_, index) => from + ((to - from) * index) / SAMPLES),
    ...edges.flatMap((edge) => [edge - EDGE_OFFSET, edge + EDGE_OFFSET]),
  ].toSorted((first, second) => first - second);

  return xs.map((x) => ({ x, y: densityAt(distribution, x) }));
}

export function distributionTicks(distribution: Distribution, domain: NumericDomain): number[] {
  return distribution.kind === "normal"
    ? landmarks(distribution).filter((value) => value >= domain[0] && value <= domain[1])
    : niceTicks(domain, UNIFORM_TICKS);
}

export function distributionPercentFormat({
  check,
  isTail,
}: {
  check: ActivityContentFor<"distributionExplorer">["check"];
  isTail?: boolean;
}) {
  if (isTail) {
    return { maximumFractionDigits: TAIL_DIGITS, unit: "%" };
  }

  return {
    maximumFractionDigits:
      check.kind === "numeric"
        ? exactFractionDigitsFor({ expected: check.answer, tolerance: check.tolerance })
        : 1,
    unit: "%",
  };
}
