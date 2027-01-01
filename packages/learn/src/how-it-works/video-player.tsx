const LENGTH = "52:10";

const SLIDE_PILES = [
  { rows: 6, x: 62 },
  { rows: 4, x: 112 },
  { rows: 5, x: 162 },
] as const;

const FLOOR = 122;
const ROW = 12;

/** A recorded class, paused: slides, a teacher in the corner, and most of an hour to go. */
export function VideoPlayer() {
  return (
    <div className="relative aspect-16/10 w-[18.5em] overflow-hidden rounded-[1.1em] bg-neutral-900 text-white shadow-[0_0.5em_1.75em_#00000033]">
      <svg className="absolute inset-0 size-full" viewBox="0 0 296 185">
        <rect fill="white" fillOpacity="0.07" height="185" width="296" />
        <rect fill="white" fillOpacity="0.16" height="7" rx="3.5" width="86" x="28" y="24" />
        {SLIDE_PILES.flatMap(({ rows, x }) =>
          Array.from({ length: rows }, (_, row) => (
            <rect
              fill="white"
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
        <g fill="white">
          <rect fillOpacity="0.1" height="56" rx="10" width="56" x="222" y="18" />
          <circle cx="250" cy="39" fillOpacity="0.3" r="9" />
          <path d="M232 74c0-11 8-17 18-17s18 6 18 17z" fillOpacity="0.3" />
        </g>
      </svg>
      <span className="absolute inset-0 m-auto grid size-[4em] place-items-center rounded-full bg-white text-neutral-900">
        <svg className="ms-[0.2em] size-[1.7em]" viewBox="0 0 24 24">
          <path
            d="M7 4.6v14.8L19 12z"
            fill="currentColor"
            stroke="currentColor"
            strokeLinejoin="round"
            strokeWidth="2.4"
          />
        </svg>
      </span>
      <span className="absolute inset-x-[1.2em] bottom-[0.95em] flex items-center gap-[0.8em]">
        <span className="relative h-[0.25em] flex-1 rounded-full bg-white/30">
          <span className="absolute inset-y-0 inset-s-0 w-[4%] rounded-full bg-white" />
        </span>
        <span className="text-[0.85em] leading-none font-medium tabular-nums">{LENGTH}</span>
      </span>
    </div>
  );
}
