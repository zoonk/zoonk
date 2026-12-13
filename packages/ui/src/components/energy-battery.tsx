import { cn } from "@zoonk/ui/lib/utils";
import { useId } from "react";

const BOX = { height: 52, width: 100 };
const CAP = { height: 18, width: 7 };
const STAGGER_MS = 90;

/**
 * How far a cell's track and charge run past its outline. The outline alone draws the cell's edge,
 * so no rim of the track shows around the charge, and a gain overlaps the charge it adds to.
 */
const BLEED = 1;

const DETAIL = {
  mark: { cells: 1, gap: 0, pad: 13, radius: 3, shell: 12, stroke: 7 },
  object: { cells: 5, gap: 3.5, pad: 9, radius: 3.5, shell: 11, stroke: 4 },
} as const;

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Energy as a battery on its side that fills in amber. `size="object"` is the battery as a screen's
 * object, five cells with the last one part full; `size="mark"` is the same battery small enough for
 * a row, one fill. `share` and `from` run 0 to 1: with `from`, the charge it gained fills in once,
 * cell by cell. As wide as its `className` says. Decorative unless it has a `label`.
 */
export function EnergyBattery({
  className,
  from,
  label,
  share,
  size = "mark",
}: {
  className?: string;
  from?: number;
  label?: string;
  share: number;
  size?: keyof typeof DETAIL;
}) {
  const id = useId();
  const { cells, gap, pad, radius, shell, stroke } = DETAIL[size];
  const room = BOX.width - CAP.width - 3 - pad * 2;
  const cell = (room - gap * (cells - 1)) / cells;
  const height = BOX.height - pad * 2;
  const before = from === undefined ? share : Math.min(from, share);

  return (
    <svg
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("h-auto shrink-0 overflow-visible rtl:-scale-x-100", className)}
      data-slot="energy-battery"
      role={label ? "img" : undefined}
      viewBox={`0 0 ${BOX.width} ${BOX.height}`}
    >
      <g className={size === "mark" ? "text-foreground/55" : "text-foreground"}>
        <rect
          fill="none"
          height={BOX.height - stroke}
          rx={shell}
          stroke="currentColor"
          strokeWidth={stroke}
          width={BOX.width - CAP.width - 3 - stroke}
          x={stroke / 2}
          y={stroke / 2}
        />
        <rect
          fill="currentColor"
          height={CAP.height}
          rx={3}
          width={CAP.width}
          x={BOX.width - CAP.width - 1}
          y={(BOX.height - CAP.height) / 2}
        />
      </g>

      {Array.from({ length: cells }, (_, index) => {
        const x = pad + index * (cell + gap);
        const held = clamp(before * cells - index);
        const full = clamp(share * cells - index);

        const span = (start: number, end: number) => ({
          height: height + BLEED * 2,
          width: cell * (end - start) + BLEED + (end === 1 ? BLEED : 0),
          x: x + cell * start - BLEED,
          y: pad - BLEED,
        });

        return (
          <g key={index}>
            <clipPath id={`${id}-${index}`}>
              <rect height={height} rx={radius} width={cell} x={x} y={pad} />
            </clipPath>

            <g clipPath={`url(#${id}-${index})`}>
              <rect className="fill-surface-3" {...span(0, 1)} />

              <g className="fill-energy">
                {held > 0 && <rect {...span(0, held)} />}
                {full > held && (
                  <rect
                    className="animate-fill origin-left transform-fill"
                    data-slot="energy-battery-gain"
                    style={{ animationDelay: `${index * STAGGER_MS}ms` }}
                    {...span(held, full)}
                  />
                )}
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
