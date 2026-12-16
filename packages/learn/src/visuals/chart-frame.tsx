import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type LinearScale } from "@zoonk/utils/plot-scale";
import { SURFACE_CLASS } from "../_components/surface";
import { LABEL_GAP } from "./_utils/chart-layout";
import { type KeyEntry } from "./_utils/point-labels";
import { type ChartSize, LABEL_FONT_SIZE } from "./_utils/use-chart-size";

export function ChartFigure({
  action,
  children,
  className,
  slot,
  title,
}: {
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  slot: string;
  title: string;
}) {
  return (
    <figure
      aria-label={title}
      className={cn(SURFACE_CLASS, "relative flex w-full flex-col gap-3 p-4", className)}
      data-slot={slot}
    >
      {/* The figure's name already announces the title. */}
      <figcaption
        aria-hidden="true"
        className={cn("text-foreground text-sm font-semibold text-balance", action && "pe-10")}
      >
        {title}
      </figcaption>

      {action && <div className="absolute inset-e-2 top-2">{action}</div>}

      {children}
    </figure>
  );
}

export function ChartDrawing({
  boxWidth,
  children,
  height,
  measured,
  ref,
  scale,
  width,
}: ChartSize & { children: React.ReactNode; height: number }) {
  return (
    <div className="w-full text-xs" ref={ref}>
      {measured ? (
        <svg
          aria-hidden="true"
          className="block overflow-visible tracking-normal tabular-nums select-none"
          fontSize={LABEL_FONT_SIZE}
          height={height * scale}
          textRendering="geometricPrecision"
          viewBox={`0 0 ${width} ${height}`}
          width={boxWidth}
        >
          {children}
        </svg>
      ) : (
        <Skeleton aria-hidden="true" style={{ height: `${height / LABEL_FONT_SIZE}em` }} />
      )}
    </div>
  );
}

export function ValueGrid({
  left,
  right,
  ticks,
  y,
}: {
  left: number;
  right: number;
  ticks: { label: string; line?: boolean; value: number }[];
  y: LinearScale;
}) {
  return ticks.map((tick) => {
    const at = y.toPixel(tick.value);

    return (
      <g key={tick.value}>
        {tick.line !== false && (
          <line className="stroke-viz-grid" x1={left} x2={right} y1={at} y2={at} />
        )}
        <text
          className="fill-muted-foreground"
          dominantBaseline="middle"
          textAnchor="end"
          x={left - LABEL_GAP}
          y={at}
        >
          {tick.label}
        </text>
      </g>
    );
  });
}

export function ScreenReaderData({ children }: { children: React.ReactNode }) {
  return (
    <div aria-live="off" className="sr-only">
      {children}
    </div>
  );
}

export function PlotKey({ entries }: { entries: KeyEntry[] }) {
  if (entries.length === 0) {
    return null;
  }

  return (
    <ol aria-hidden="true" className="flex flex-col gap-1 text-xs">
      {entries.map((entry) => (
        <li className="flex gap-2" key={entry.marker}>
          <span className="text-foreground w-4 shrink-0 text-right font-medium tabular-nums">
            {entry.marker}
          </span>
          <span className="text-muted-foreground">{entry.label}</span>
        </li>
      ))}
    </ol>
  );
}
