const CENTER = { x: 150, y: 92 } as const;

const BRANCHES = [
  { className: "fill-viz-accent stroke-viz-accent", leaves: [14, 40], side: -1, y: 27 },
  { className: "fill-viz-secondary stroke-viz-secondary", leaves: [142, 168], side: -1, y: 155 },
  { className: "fill-success stroke-success", leaves: [14, 40], side: 1, y: 27 },
  { className: "fill-destructive stroke-destructive", leaves: [142, 168], side: 1, y: 155 },
] as const;

const NODE = { height: 20, width: 54 } as const;
const NODE_AWAY = 72;
const LEAF_AWAY = 112;
const LEAF_WIDTH = 32;

/** A chapter on one page: its subject in the middle and a branch for each main idea. */
export function MapCard() {
  return (
    <svg className="mx-auto block w-full p-3" viewBox="0 0 300 184">
      {BRANCHES.map(({ className, leaves, side, y }) => {
        const node = CENTER.x + side * NODE_AWAY;
        const leaf = CENTER.x + side * LEAF_AWAY;

        return (
          <g className={className} key={`${side}-${y}`} strokeLinecap="round">
            <path
              d={`M${CENTER.x} ${CENTER.y}C${CENTER.x + side * 20} ${y} ${CENTER.x + side * 30} ${y} ${node} ${y}`}
              fill="none"
              strokeWidth="3"
            />
            {leaves.map((leafY) => (
              <g key={leafY}>
                <path
                  d={`M${node} ${y}Q${leaf - side * 6} ${y} ${leaf} ${leafY}`}
                  fill="none"
                  strokeOpacity="0.5"
                  strokeWidth="2"
                />
                <rect
                  className="fill-foreground/15 stroke-none"
                  height="7"
                  rx="3.5"
                  width={LEAF_WIDTH}
                  x={side > 0 ? leaf : leaf - LEAF_WIDTH}
                  y={leafY - 3.5}
                />
              </g>
            ))}
            <rect
              height={NODE.height}
              rx={NODE.height / 2}
              stroke="none"
              width={NODE.width}
              x={node - NODE.width / 2}
              y={y - NODE.height / 2}
            />
            <rect
              className="fill-card stroke-none"
              height="5"
              rx="2.5"
              width="30"
              x={node - 15}
              y={y - 2.5}
            />
          </g>
        );
      })}
      <rect className="fill-foreground" height="38" rx="19" width="92" x="104" y="73" />
      <rect className="fill-background" height="7" rx="3.5" width="54" x="123" y="88.5" />
    </svg>
  );
}
