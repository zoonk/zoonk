import { cn } from "@zoonk/ui/lib/utils";

const LENGTH = "52:10";
const INK = "#171717";

const SLIDE_PILES = [
  { rows: 6, x: 62 },
  { rows: 4, x: 112 },
  { rows: 5, x: 162 },
] as const;

const FLOOR = 122;
const ROW = 12;

/**
 * A long lesson on video, paused near its start: dark in both schemes, as players are. Once another
 * picture is over it, its play button goes, which would show as half a white circle at the edge.
 */
export function VideoPlayer({ covered = false }: { covered?: boolean }) {
  return (
    <svg
      className="block rounded-2xl shadow-lg"
      fill="white"
      style={{ width: "18.5em" }}
      viewBox="0 0 296 185"
    >
      <rect fill={INK} height="185" width="296" />
      <rect fillOpacity="0.07" height="185" width="296" />
      <rect fillOpacity="0.16" height="7" rx="3.5" width="86" x="28" y="24" />
      {SLIDE_PILES.flatMap(({ rows, x }) =>
        Array.from({ length: rows }, (_, row) => (
          <rect
            fillOpacity="0.16"
            height="8"
            key={`${x}-${String(row)}`}
            rx="2.5"
            width="36"
            x={x}
            y={FLOOR - (row + 1) * ROW}
          />
        )),
      )}
      <rect fillOpacity="0.1" height="56" rx="10" width="56" x="222" y="18" />
      <circle cx="250" cy="39" fillOpacity="0.3" r="9" />
      <path d="M232 74c0-11 8-17 18-17s18 6 18 17z" fillOpacity="0.3" />
      <g className={cn("transition-opacity", covered && "opacity-0")}>
        <circle cx="148" cy="92.5" r="32" />
        <path
          d="M144 84v17l13-8.5z"
          fill={INK}
          stroke={INK}
          strokeLinejoin="round"
          strokeWidth="2.7"
        />
      </g>
      <rect fillOpacity="0.3" height="4" rx="2" width="208" x="19" y="161" />
      <rect height="4" rx="2" width="9" x="19" y="161" />
      <text fontSize="13.6" fontWeight="500" textAnchor="end" x="277" y="167.8">
        {LENGTH}
      </text>
    </svg>
  );
}
