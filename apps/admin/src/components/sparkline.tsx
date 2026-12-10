import { cn } from "@zoonk/ui/lib/utils";

const WIDTH = 100;
const HEIGHT = 32;
const PERCENT = 100;
/** Room for the line's own thickness, so a peak or a zero isn't cut by the box. */
const INSET = 2;

type Point = { x: number; y: number };

function toPoints(values: readonly number[]): Point[] {
  const top = Math.max(...values, 0);
  const step = values.length > 1 ? WIDTH / (values.length - 1) : 0;

  return values.map((value, index) => ({
    x: index * step,
    y: top > 0 ? INSET + (1 - value / top) * (HEIGHT - INSET * 2) : HEIGHT - INSET,
  }));
}

function line(points: readonly Point[]): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`).join(" ");
}

function area(points: readonly Point[]): string {
  const first = points.at(0);
  const last = points.at(-1);

  return first && last ? `${line(points)} L${last.x},${HEIGHT} L${first.x},${HEIGHT} Z` : "";
}

export type SparklinePeriods = { before: string; current: string };

/**
 * A number's recent shape, from zero: the period the number counts in the text color, what came
 * before it (`before` points) in gray, and a dot on the newest value. With `periods` a rule splits
 * the two and each is named under its own half. It has no axis: its tile says the value and links
 * to the chart that has one.
 */
export function Sparkline({
  before = 0,
  className,
  label,
  periods,
  values,
}: {
  /** How many leading values belong to the period before the one the number counts. */
  before?: number;
  className?: string;
  label: string;
  periods?: SparklinePeriods;
  values: readonly number[];
}) {
  const points = toPoints(values);
  const last = points.at(-1);

  if (!last || points.length < 2) {
    return null;
  }

  const earlier = points.slice(0, before + 1);
  const current = points.slice(before);
  const split = before > 0 ? points[before] : undefined;

  const graph = (
    <span
      aria-label={label}
      className={cn("relative block h-8", !periods && className)}
      data-slot="sparkline"
      role="img"
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-full overflow-visible"
        preserveAspectRatio="none"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      >
        {periods && split ? (
          <path
            className="stroke-border"
            d={`M${split.x},0 L${split.x},${HEIGHT}`}
            strokeDasharray="2 2"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        <path className="fill-foreground/6" d={area(current)} />
        {earlier.length > 1 ? (
          <path
            className="stroke-foreground/25 fill-none"
            d={line(earlier)}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        <path
          className="stroke-foreground fill-none"
          d={line(current)}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="bg-foreground ring-background absolute -right-0.75 size-1.5 -translate-y-1/2 rounded-full ring-2"
        style={{ top: `${(last.y / HEIGHT) * PERCENT}%` }}
      />
    </span>
  );

  if (!periods || !split) {
    return graph;
  }

  const splitAt = `${(split.x / WIDTH) * PERCENT}%`;

  return (
    <span className={cn("flex flex-col gap-1", className)}>
      {graph}
      <span aria-hidden="true" className="text-faint flex text-xs leading-none">
        <span className="truncate pe-1.5" style={{ width: splitAt }}>
          {periods.before}
        </span>
        <span className="min-w-0 flex-1 truncate ps-1.5">{periods.current}</span>
      </span>
    </span>
  );
}
