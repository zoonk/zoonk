import { ActivityPlotDot, ActivityPlotLabel } from "../_components/activity-plot";

const ENDPOINT_RADIUS = 4.5;
const DELTA_OFFSET = -12;
const READING_OFFSET = 10;

/** A span's two ends: what the line reads at each, or once it's measured, how much it changed. */
export function SpanMarks({
  change,
  reading,
  span: { from, to },
  yAt,
}: {
  /** Null while working it out is the learner's. */
  change: string | null;
  reading: (x: number) => string;
  span: { from: number; to: number };
  yAt: (x: number) => number;
}) {
  return (
    <g>
      {[from, to].map((x) => (
        <ActivityPlotDot
          className="fill-viz-secondary"
          key={x}
          radius={ENDPOINT_RADIUS}
          x={x}
          y={yAt(x)}
        />
      ))}

      {change === null ? (
        <>
          <ActivityPlotLabel
            anchor="end"
            className="text-sm"
            dx={-READING_OFFSET}
            dy={-READING_OFFSET / 2}
            x={from}
            y={yAt(from)}
          >
            {reading(from)}
          </ActivityPlotLabel>
          <ActivityPlotLabel className="text-sm" dy={DELTA_OFFSET} x={to} y={yAt(to)}>
            {reading(to)}
          </ActivityPlotLabel>
        </>
      ) : (
        <ActivityPlotLabel
          className="fill-viz-secondary text-xs"
          dy={DELTA_OFFSET}
          x={(from + to) / 2}
          y={Math.max(yAt(from), yAt(to))}
        >
          {change}
        </ActivityPlotLabel>
      )}
    </g>
  );
}
