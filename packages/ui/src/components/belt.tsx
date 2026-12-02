import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor, LEVELS_PER_COLOR } from "@zoonk/utils/belt-level";

const TIED = (
  <>
    <polygon points="18.6,12.5 22.4,12.5 16.6,27.6 12.2,27.6" />
    <polygon points="21.6,12.5 25.4,12.5 31.8,27.6 27.4,27.6" />
    <rect height="8" rx="2" width="41" x="1.5" y="6" />
    <rect height="13" rx="3" width="10" x="17" y="3.5" />
  </>
);

const FOLDED = (
  <>
    <rect height="7" rx="2" width="34" x="5" y="7.5" />
    <rect height="7" rx="2" width="34" x="5" y="15.5" />
    <rect height="15" rx="2" width="8" x="31" y="7.5" />
  </>
);

/**
 * A belt in its color: knotted once it's earned, folded while it's still ahead. As wide as its
 * `className` says, at any size from a row's mark to a screen's object. White and black take an
 * outline where the page would swallow them. Decorative unless it has a `label`.
 */
export function Belt({
  className,
  color,
  label,
  tied = true,
  ...props
}: Omit<React.ComponentProps<"svg">, "color"> & {
  color: BeltColor;
  label?: string;
  tied?: boolean;
}) {
  const shapes = tied ? TIED : FOLDED;

  return (
    <svg
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("h-auto shrink-0 overflow-visible", className)}
      data-slot="belt"
      fill="currentColor"
      role={label ? "img" : undefined}
      style={{ color: `var(--belt-${color})` }}
      viewBox={tied ? "0 0 44 30" : "3.5 0 37 30"}
      {...props}
    >
      {(color === "white" || color === "black") && (
        <g
          className={
            color === "white"
              ? "stroke-foreground/50 dark:stroke-none"
              : "stroke-none dark:stroke-white/50"
          }
          fill="none"
          strokeLinejoin="round"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        >
          {shapes}
        </g>
      )}

      <g className={cn(color === "black" && "dark:fill-black")}>{shapes}</g>
    </svg>
  );
}

const LIGHT_BELTS: ReadonlySet<BeltColor> = new Set(["white", "yellow", "orange", "green"]);

const STRAP = { height: 44, top: 18, width: 300 };
const RANK = { left: 186, width: 96 };
const STRIPE = { height: 34, pitch: 9, top: 23, width: 4.5 };
const STRIPES_LEFT = RANK.left + (RANK.width - STRIPE.pitch * LEVELS_PER_COLOR + STRIPE.width) / 2;
const STITCH_INSET = 12;
const HALO = 3;

function Stitches({ from, to }: { from: number; to: number }) {
  return (
    <>
      <line x1={from} x2={to} y1={STRAP.top + STITCH_INSET} y2={STRAP.top + STITCH_INSET} />
      <line
        x1={from}
        x2={to}
        y1={STRAP.top + STRAP.height - STITCH_INSET}
        y2={STRAP.top + STRAP.height - STITCH_INSET}
      />
    </>
  );
}

function RankStripe({
  arrives,
  index,
  level,
  marked,
  share,
}: {
  arrives: { delayMs: number } | null;
  index: number;
  level: number;
  marked: boolean;
  share?: number;
}) {
  const x = STRIPES_LEFT + index * STRIPE.pitch;
  const isNewest = index === level - 1;

  if (index >= level) {
    const filled = index === level && share ? STRIPE.height * Math.min(1, share) : 0;

    return (
      <>
        <rect
          className="fill-white/15"
          height={STRIPE.height}
          rx={1}
          width={STRIPE.width}
          x={x}
          y={STRIPE.top}
        />
        {filled > 0 && (
          <rect
            className="fill-brain"
            height={filled}
            rx={1}
            width={STRIPE.width}
            x={x}
            y={STRIPE.top + STRIPE.height - filled}
          />
        )}
      </>
    );
  }

  return (
    <>
      {isNewest && marked && (
        <rect
          className="fill-white/30"
          height={STRIPE.height + HALO * 2}
          rx={HALO}
          width={STRIPE.width + HALO * 2}
          x={x - HALO}
          y={STRIPE.top - HALO}
        />
      )}
      <rect
        className={cn(
          "fill-white",
          isNewest && arrives && "animate-settle origin-center transform-fill",
        )}
        data-slot={isNewest ? "level-belt-newest" : undefined}
        height={STRIPE.height}
        rx={1}
        style={isNewest && arrives ? { animationDelay: `${arrives.delayMs}ms` } : undefined}
        width={STRIPE.width}
        x={x}
        y={STRIPE.top}
      />
    </>
  );
}

/**
 * A belt with its levels on it: tied, stitched, and one white stripe on its rank bar per level
 * reached. `marked` rings the newest stripe where the screen is about it, `arrives` is the one beat
 * that stripe lands on, and `share` fills the next stripe by how close it is. Decorative unless it
 * has a `label`.
 */
export function LevelBelt({
  arrives = null,
  className,
  color,
  label,
  level,
  marked = false,
  share,
}: {
  arrives?: { delayMs: number } | null;
  className?: string;
  color: BeltColor;
  label?: string;
  level: number;
  marked?: boolean;
  share?: number;
}) {
  const edge = cn(
    color === "white" && "stroke-foreground/40",
    color === "black" && "dark:stroke-white/35",
  );

  return (
    <svg
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("h-auto shrink-0 overflow-visible", className)}
      data-slot="level-belt"
      role={label ? "img" : undefined}
      style={{ color: color === "black" ? "black" : `var(--belt-${color})` }}
      viewBox="0 0 300 136"
    >
      <g className={edge} fill="currentColor" strokeLinejoin="round" strokeWidth={1.5}>
        <polygon points="134,58 160,58 122,132 92,132" />
        <polygon points="140,58 166,58 208,132 178,132" />
        <g className="fill-black/12 stroke-none">
          <polygon points="134,58 160,58 122,132 92,132" />
          <polygon points="140,58 166,58 208,132 178,132" />
        </g>
        <rect height={STRAP.height} rx={7} width={STRAP.width} y={STRAP.top} />
      </g>

      <g
        className={LIGHT_BELTS.has(color) ? "stroke-black/15" : "stroke-white/25"}
        strokeDasharray="5 4"
        strokeWidth={1.25}
      >
        <Stitches from={10} to={124} />
        <Stitches from={176} to={290} />
      </g>

      <rect
        className={cn(
          "dark:stroke-white/25",
          color === "black" ? "fill-red-700" : "fill-neutral-950",
        )}
        height={STRAP.height}
        width={RANK.width}
        x={RANK.left}
        y={STRAP.top}
      />

      {Array.from({ length: LEVELS_PER_COLOR }, (_, index) => (
        <RankStripe
          arrives={arrives}
          index={index}
          key={index}
          level={level}
          marked={marked}
          share={share}
        />
      ))}

      <rect
        className={cn(edge, color === "white" || color === "black" ? "" : "stroke-black/15")}
        fill="currentColor"
        height={64}
        rx={11}
        strokeWidth={1.5}
        width={44}
        x={128}
        y={8}
      />
    </svg>
  );
}
