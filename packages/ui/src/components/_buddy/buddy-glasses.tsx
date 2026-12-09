import { type BuddyGlasses } from "@zoonk/utils/buddy";
import { Spark, buddyDefId, buddyDefUrl } from "./buddy-parts";

const MIRROR = "matrix(-1 0 0 1 120 0)";

/**
 * The ink frames' color. The buddy's face is always light, so worn it stays dark; a pair drawn
 * alone on a dark page sets `--glasses-ink` to a light one.
 */
const INK = "var(--glasses-ink, #221b52)";

const HIGHLIGHT = { fill: "none", stroke: "#fff", strokeLinecap: "round" } as const;

/**
 * `color` is the pair as worn. `outline` is the same paths stroked in the text color (`currentColor`)
 * with no lens, tint or shine, for a pair not earned yet.
 */
export type GlassesTone = "color" | "outline";

type FrameProps = { outline: boolean; uid: string };

/** A stroke's color, or the text color in outline. */
function ink(outline: boolean, color: string): string {
  return outline ? "currentColor" : color;
}

/** A lens's tint, or none in outline. */
function lens(outline: boolean, color: string, opacity: number) {
  return outline ? { fill: "none" } : { fill: color, fillOpacity: opacity };
}

function GoldGradient({ uid }: { uid: string }) {
  return (
    <linearGradient id={buddyDefId(uid, "glasses-gold")} x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor="#ffe7a3" />
      <stop offset=".5" stopColor="#f2b53c" />
      <stop offset="1" stopColor="#b87412" />
    </linearGradient>
  );
}

function RoundGlasses({ outline }: FrameProps) {
  const frame = ink(outline, INK);

  return (
    <g>
      <g stroke={frame} strokeLinecap="round" strokeWidth="3.4">
        <path d="M31 55 L19 51" />
        <path d="M89 55 L101 51" />
      </g>
      <g {...lens(outline, "#fff", 0.14)} stroke={frame} strokeWidth="3.8">
        <circle cx="44" cy="58" r="14" />
        <circle cx="76" cy="58" r="14" />
      </g>
      <path
        d="M58 56.5 Q60 53 62 56.5"
        fill="none"
        stroke={frame}
        strokeLinecap="round"
        strokeWidth="3.4"
      />
      {!outline && (
        <g {...HIGHLIGHT} opacity=".75" strokeWidth="2.2">
          <path d="M35 51 Q38 47 43 46" />
          <path d="M67 51 Q70 47 75 46" />
        </g>
      )}
    </g>
  );
}

const STAR_LEFT =
  "M41.01 39.60 L48.50 48.97 L60.36 50.77 L53.76 60.79 L55.71 72.62 L44.15 69.44 L33.50 74.95 L32.95 62.97 L24.42 54.55 L35.64 50.33 Z";

const STAR_RIGHT =
  "M78.99 39.60 L84.36 50.33 L95.58 54.55 L87.05 62.97 L86.50 74.95 L75.85 69.44 L64.29 72.62 L66.24 60.79 L59.64 50.77 L71.50 48.97 Z";

function StarGlasses({ outline }: FrameProps) {
  const rim = ink(outline, "#b86b00");

  return (
    <g>
      <g stroke={rim} strokeLinecap="round" strokeWidth="3.4">
        <path d="M24.4 54.5 L18 51.5" />
        <path d="M95.6 54.5 L102 51.5" />
      </g>
      <g
        {...lens(outline, "#ffd36e", 0.16)}
        stroke={rim}
        strokeLinejoin="round"
        strokeWidth={outline ? 3.8 : 5.4}
      >
        <path d={STAR_LEFT} />
        <path d={STAR_RIGHT} />
      </g>
      {!outline && (
        <>
          <g fill="none" stroke="#ffcf4a" strokeLinejoin="round" strokeWidth="3">
            <path d={STAR_LEFT} />
            <path d={STAR_RIGHT} />
          </g>
          <g stroke="#fff6d6" strokeLinecap="round" strokeWidth="1.6">
            <path d="M36 50.5 L40.6 43.5" />
            <path d="M72 50.5 L76.6 43.5" />
          </g>
          <Spark fill="#fff" size={8} x={92} y={36} />
        </>
      )}
    </g>
  );
}

const AVIATOR_LENS =
  "M29 50 C29 47.5, 31 46.5, 34 46.5 L55 46.5 C58.5 46.5, 59.5 49.5, 58.5 53 C56.5 62, 52 71, 42 71.5 C33 72, 28.5 64, 29 50 Z";

function AviatorGlasses({ outline, uid }: FrameProps) {
  const bar = ink(outline, "#e0a534");

  return (
    <g>
      {!outline && (
        <defs>
          <GoldGradient uid={uid} />
          <linearGradient id={buddyDefId(uid, "glasses-mirror")} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#1b1f5e" stopOpacity=".82" />
            <stop offset=".55" stopColor="#3a5bb8" stopOpacity=".55" />
            <stop offset="1" stopColor="#7cf5ff" stopOpacity=".4" />
          </linearGradient>
        </defs>
      )}
      <g stroke={ink(outline, "#c98b1c")} strokeLinecap="round" strokeWidth="2.4">
        <path d="M29.5 49.5 L19 48.5" />
        <path d="M90.5 49.5 L101 48.5" />
      </g>
      <g
        fill={outline ? "none" : buddyDefUrl(uid, "glasses-mirror")}
        stroke={outline ? "currentColor" : buddyDefUrl(uid, "glasses-gold")}
        strokeLinejoin="round"
        strokeWidth="2.6"
      >
        <path d={AVIATOR_LENS} />
        <path d={AVIATOR_LENS} transform={MIRROR} />
      </g>
      <path d="M55 46.5 L65 46.5" stroke={bar} strokeWidth="2.6" />
      <path
        d="M57.5 52.5 Q60 50.3 62.5 52.5"
        fill="none"
        stroke={bar}
        strokeLinecap="round"
        strokeWidth="2.2"
      />
      {!outline && (
        <>
          <g {...HIGHLIGHT} opacity=".55" strokeWidth="2.6">
            <path d="M33 60 L45 49" />
            <path d="M65 60 L77 49" />
          </g>
          <g {...HIGHLIGHT} opacity=".4" strokeWidth="1.8">
            <path d="M36 65 L41 60.5" />
            <path d="M68 65 L73 60.5" />
          </g>
        </>
      )}
    </g>
  );
}

const CAT_EYE_LENS =
  "M57 52 C50 46, 38 45, 26.5 43.5 C28 50, 29 56, 31.5 62 C34.5 70, 46 73, 53.5 68.5 C58.5 65, 59.5 57, 57 52 Z";

function CatEyeGlasses({ outline }: FrameProps) {
  const rim = ink(outline, "#ff4f9a");

  return (
    <g>
      <g stroke={ink(outline, "#c42a6e")} strokeLinecap="round" strokeWidth="3.2">
        <path d="M29.5 50 L19 49" />
        <path d="M90.5 50 L101 49" />
      </g>
      <g {...lens(outline, "#fff", 0.14)} stroke={rim} strokeLinejoin="round" strokeWidth="3.8">
        <path d={CAT_EYE_LENS} />
        <path d={CAT_EYE_LENS} transform={MIRROR} />
      </g>
      <path
        d="M56.5 53.5 Q60 50 63.5 53.5"
        fill="none"
        stroke={rim}
        strokeLinecap="round"
        strokeWidth="3.4"
      />
      {!outline && (
        <>
          <g {...HIGHLIGHT} opacity=".7" strokeWidth="2">
            <path d="M33 50 Q37 47.5 42 47.5" />
            <path d="M78 47.5 Q83 47.5 87 50" />
          </g>
          <circle cx="28.5" cy="45.5" fill="#fff" r="1.9" />
          <circle cx="91.5" cy="45.5" fill="#fff" r="1.9" />
          <circle cx="32.8" cy="46.6" fill="#ffe0f0" r="1.1" />
          <circle cx="87.2" cy="46.6" fill="#ffe0f0" r="1.1" />
        </>
      )}
    </g>
  );
}

function RetroGlasses({ outline, uid }: FrameProps) {
  return (
    <g>
      {!outline && (
        <defs>
          <linearGradient id={buddyDefId(uid, "glasses-tortoise")} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#6b3514" />
            <stop offset=".3" stopColor="#b8692c" />
            <stop offset=".55" stopColor="#4a220c" />
            <stop offset=".8" stopColor="#a45a22" />
            <stop offset="1" stopColor="#3d1b08" />
          </linearGradient>
        </defs>
      )}
      <g stroke={ink(outline, "#5a2a10")} strokeLinecap="round" strokeWidth="4">
        <path d="M29.5 50 L18.5 48.5" />
        <path d="M90.5 50 L101.5 48.5" />
      </g>
      <g
        {...lens(outline, "#fff", 0.12)}
        stroke={outline ? "currentColor" : buddyDefUrl(uid, "glasses-tortoise")}
        strokeWidth={outline ? 4 : 5}
      >
        <rect height="25" rx="7" width="29" x="29.5" y="45.5" />
        <rect height="25" rx="7" width="29" x="61.5" y="45.5" />
      </g>
      <path
        d="M57.5 53 Q60 49.5 62.5 53"
        fill="none"
        stroke={ink(outline, "#6b3514")}
        strokeLinecap="round"
        strokeWidth="4"
      />
      {!outline && (
        <>
          <g {...HIGHLIGHT} opacity=".7" strokeWidth="1.8">
            <path d="M34 50.5 L41 50.5" />
            <path d="M66 50.5 L73 50.5" />
          </g>
          <circle cx="31" cy="47.5" fill="#f3d9a4" r="1.2" />
          <circle cx="89" cy="47.5" fill="#f3d9a4" r="1.2" />
        </>
      )}
    </g>
  );
}

/**
 * The monocle's chain: `hanging` below the face on a whole buddy, `short` falling from the lens's
 * side when it's drawn alone, so it reads as a monocle, never a lone circle or a magnifier.
 */
export type MonocleChain = "hanging" | "short" | "none";

const MONOCLE_CHAIN: Record<Exclude<MonocleChain, "none">, string> = {
  hanging: "M86.5 69 C 94 80, 88 92, 74 97.5",
  short: "M90.5 58 C 97.5 58, 100.5 63, 100.5 70 L 100.5 78",
};

/** Where the chain meets the lens. */
const MONOCLE_STUD: Record<MonocleChain, { cx: number; cy: number }> = {
  hanging: { cx: 87, cy: 68 },
  none: { cx: 87, cy: 68 },
  short: { cx: 90.5, cy: 58 },
};

function MonocleGlasses({ chain, outline, uid }: FrameProps & { chain: MonocleChain }) {
  return (
    <g>
      {!outline && (
        <defs>
          <GoldGradient uid={uid} />
        </defs>
      )}
      {chain !== "none" && (
        <path
          d={MONOCLE_CHAIN[chain]}
          fill="none"
          stroke={ink(outline, "#e0a534")}
          strokeDasharray="2.6 1.8"
          strokeLinecap="round"
          strokeWidth="1.8"
        />
      )}
      <circle
        cx="76"
        cy="58"
        {...lens(outline, "#fff", 0.16)}
        r="14.5"
        stroke={outline ? "currentColor" : buddyDefUrl(uid, "glasses-gold")}
        strokeWidth="3.6"
      />
      {!outline && (
        <>
          <circle
            cx="76"
            cy="58"
            fill="none"
            opacity=".7"
            r="12"
            stroke="#9c6b12"
            strokeWidth=".9"
          />
          <path d="M67 51 Q70 46.5 75 45.5" {...HIGHLIGHT} opacity=".75" strokeWidth="2.2" />
          <circle {...MONOCLE_STUD[chain]} fill="#f2b53c" r="1.8" />
        </>
      )}
    </g>
  );
}

const DIAMOND_LENS = "M44 43.5 L57.5 58 L44 72.5 L30.5 58 Z";

function DiamondGlasses({ outline }: FrameProps) {
  const rim = ink(outline, "#2f55d4");

  return (
    <g>
      <g stroke={ink(outline, "#2341a8")} strokeLinecap="round" strokeWidth="3.4">
        <path d="M31.5 56.5 L19 51.5" />
        <path d="M88.5 56.5 L101 51.5" />
      </g>
      <g {...lens(outline, "#9fdcff", 0.3)} stroke={rim} strokeLinejoin="round" strokeWidth="3.8">
        <path d={DIAMOND_LENS} />
        <path d={DIAMOND_LENS} transform={MIRROR} />
      </g>
      <path d="M57.5 58 L62.5 58" stroke={rim} strokeLinecap="round" strokeWidth="3.4" />
      {!outline && (
        <g {...HIGHLIGHT} opacity=".8" strokeWidth="2">
          <path d="M36 55.5 L41.5 49.5" />
          <path d="M68 55.5 L73.5 49.5" />
        </g>
      )}
    </g>
  );
}

const HEART_LENS =
  "M44 71 C38 66.5 29.5 60.5 29.5 52.8 C29.5 48 33 45 37 45 C40.3 45 42.6 47 44 49.6 C45.4 47 47.7 45 51 45 C55 45 58.5 48 58.5 52.8 C58.5 60.5 50 66.5 44 71 Z";

function HeartGlasses({ outline }: FrameProps) {
  const rim = ink(outline, "#e11d48");

  return (
    <g>
      <g stroke={ink(outline, "#be123c")} strokeLinecap="round" strokeWidth="3.2">
        <path d="M30 51 L19 48.5" />
        <path d="M90 51 L101 48.5" />
      </g>
      <g {...lens(outline, "#ff8fb0", 0.28)} stroke={rim} strokeLinejoin="round" strokeWidth="3.8">
        <path d={HEART_LENS} />
        <path d={HEART_LENS} transform={MIRROR} />
      </g>
      <path
        d="M57.5 52.5 Q60 50 62.5 52.5"
        fill="none"
        stroke={rim}
        strokeLinecap="round"
        strokeWidth="3.4"
      />
      {!outline && (
        <g {...HIGHLIGHT} opacity=".8" strokeWidth="2">
          <path d="M33.5 51.5 Q34.5 48.5 37.5 48.2" />
          <path d="M65.5 51.5 Q66.5 48.5 69.5 48.2" />
        </g>
      )}
    </g>
  );
}

const SHUTTER_SLATS = [52, 56, 60, 64] as const;

function ShutterGlasses({ outline }: FrameProps) {
  const rim = ink(outline, "#f2600f");

  return (
    <g>
      <g stroke={ink(outline, "#c24a06")} strokeLinecap="round" strokeWidth="3.4">
        <path d="M30 51 L19 49" />
        <path d="M90 51 L101 49" />
      </g>
      <g {...lens(outline, "#fff", 0.12)} stroke={rim} strokeWidth="3.6">
        <rect height="23" rx="4.5" width="29" x="29.5" y="46.5" />
        <rect height="23" rx="4.5" width="29" x="61.5" y="46.5" />
      </g>
      <g stroke={rim} strokeWidth="2.4">
        {SHUTTER_SLATS.map((y) => (
          <path d={`M31 ${y} L57 ${y} M63 ${y} L89 ${y}`} key={y} />
        ))}
      </g>
      <path
        d="M57.5 54 Q60 51 62.5 54"
        fill="none"
        stroke={rim}
        strokeLinecap="round"
        strokeWidth="3.4"
      />
      {!outline && (
        <g {...HIGHLIGHT} opacity=".75" strokeWidth="1.6">
          <path d="M33.5 49.4 L39 49.4" />
          <path d="M65.5 49.4 L71 49.4" />
        </g>
      )}
    </g>
  );
}

const HALF_MOON_LENS = "M30.5 59.5 L57.5 59.5 A13.5 12.5 0 0 1 30.5 59.5 Z";

function HalfMoonGlasses({ outline }: FrameProps) {
  const rim = ink(outline, INK);

  return (
    <g>
      <g stroke={rim} strokeLinecap="round" strokeWidth="3.2">
        <path d="M31 59.5 L19 54" />
        <path d="M89 59.5 L101 54" />
      </g>
      <g {...lens(outline, "#fff", 0.16)} stroke={rim} strokeLinejoin="round" strokeWidth="3.6">
        <path d={HALF_MOON_LENS} />
        <path d={HALF_MOON_LENS} transform={MIRROR} />
      </g>
      <path
        d="M57.5 59.5 Q60 56.5 62.5 59.5"
        fill="none"
        stroke={rim}
        strokeLinecap="round"
        strokeWidth="3.2"
      />
      {!outline && (
        <g {...HIGHLIGHT} opacity=".75" strokeWidth="2">
          <path d="M35.5 63 Q37.5 67 41.5 68" />
          <path d="M67.5 63 Q69.5 67 73.5 68" />
        </g>
      )}
    </g>
  );
}

function GogglesGlasses({ outline }: FrameProps) {
  const band = ink(outline, INK);

  return (
    <g>
      <g stroke={band} strokeWidth="8">
        <path d="M30 57 L16.5 55" />
        <path d="M90 57 L103.5 55" />
      </g>
      <path
        d="M56 52 L64 52 L64 63 L56 63 Z"
        fill={outline ? "none" : band}
        stroke={band}
        strokeLinejoin="round"
        strokeWidth="2.4"
      />
      <g {...lens(outline, "#ffb93d", 0.38)} stroke={band} strokeWidth="5">
        <circle cx="44" cy="58" r="14" />
        <circle cx="76" cy="58" r="14" />
      </g>
      <g fill="none" stroke={ink(outline, "#e0a534")} strokeWidth="1.8">
        <circle cx="44" cy="58" r="11" />
        <circle cx="76" cy="58" r="11" />
      </g>
      {!outline && (
        <g {...HIGHLIGHT} opacity=".75" strokeWidth="2.2">
          <path d="M36.5 52.5 Q39 49.5 43 49" />
          <path d="M68.5 52.5 Q71 49.5 75 49" />
        </g>
      )}
    </g>
  );
}

const HEXAGON_LENS = "M29.5 58 L36.75 45.4 L51.25 45.4 L58.5 58 L51.25 70.6 L36.75 70.6 Z";

function HexagonGlasses({ outline }: FrameProps) {
  const rim = ink(outline, "#c0603f");

  return (
    <g>
      <g stroke={ink(outline, "#9c4a2e")} strokeLinecap="round" strokeWidth="3.2">
        <path d="M30.5 56.5 L19 51.5" />
        <path d="M89.5 56.5 L101 51.5" />
      </g>
      <g {...lens(outline, "#ffd6c4", 0.22)} stroke={rim} strokeLinejoin="round" strokeWidth="3.6">
        <path d={HEXAGON_LENS} />
        <path d={HEXAGON_LENS} transform={MIRROR} />
      </g>
      <path d="M58.5 58 L61.5 58" stroke={rim} strokeLinecap="round" strokeWidth="3.4" />
      {!outline && (
        <g {...HIGHLIGHT} opacity=".75" strokeWidth="2">
          <path d="M34.5 55.5 L38.5 48.8" />
          <path d="M66.5 55.5 L70.5 48.8" />
        </g>
      )}
    </g>
  );
}

function FlipUpGlasses({ outline }: FrameProps) {
  const frame = ink(outline, INK);

  return (
    <g>
      <g stroke={frame} strokeLinecap="round" strokeWidth="3.4">
        <path d="M31 55 L19 51" />
        <path d="M89 55 L101 51" />
        <path d="M37.5 44.5 L36.5 40.5 M50.5 44.5 L51.5 40.5" />
        <path d="M69.5 44.5 L68.5 40.5 M82.5 44.5 L83.5 40.5" />
      </g>
      <g {...lens(outline, "#1d5a4c", 0.9)} stroke={frame} strokeWidth="3">
        <ellipse cx="44" cy="36.5" rx="14" ry="5" />
        <ellipse cx="76" cy="36.5" rx="14" ry="5" />
      </g>
      <g {...lens(outline, "#fff", 0.14)} stroke={frame} strokeWidth="3.8">
        <circle cx="44" cy="58" r="13.5" />
        <circle cx="76" cy="58" r="13.5" />
      </g>
      <path
        d="M57.5 56.5 Q60 53 62.5 56.5"
        fill="none"
        stroke={frame}
        strokeLinecap="round"
        strokeWidth="3.4"
      />
      {!outline && (
        <g {...HIGHLIGHT} opacity=".75" strokeWidth="2">
          <path d="M35.5 51 Q38 47.5 42.5 46.8" />
          <path d="M67.5 51 Q70 47.5 74.5 46.8" />
          <path d="M36 34.5 L42 33.6" opacity=".6" />
          <path d="M68 34.5 L74 33.6" opacity=".6" />
        </g>
      )}
    </g>
  );
}

/**
 * Every pair in the face's 120-unit box (eyes at x 44 and 76, y 58). The buddy wears it, and the
 * collection draws it alone (`BuddyGlassesArt`), so a pair looks the same everywhere.
 */
export function BuddyGlassesFrame({
  chain,
  glasses,
  tone = "color",
  uid,
}: {
  chain: MonocleChain;
  glasses: BuddyGlasses;
  tone?: GlassesTone;
  uid: string;
}) {
  const frame = { outline: tone === "outline", uid };

  switch (glasses) {
    case "aviator":
      return <AviatorGlasses {...frame} />;
    case "catEye":
      return <CatEyeGlasses {...frame} />;
    case "diamond":
      return <DiamondGlasses {...frame} />;
    case "flipUp":
      return <FlipUpGlasses {...frame} />;
    case "goggles":
      return <GogglesGlasses {...frame} />;
    case "halfMoon":
      return <HalfMoonGlasses {...frame} />;
    case "heart":
      return <HeartGlasses {...frame} />;
    case "hexagon":
      return <HexagonGlasses {...frame} />;
    case "monocle":
      return <MonocleGlasses chain={chain} {...frame} />;
    case "retro":
      return <RetroGlasses {...frame} />;
    case "round":
      return <RoundGlasses {...frame} />;
    case "shutter":
      return <ShutterGlasses {...frame} />;
    case "star":
      return <StarGlasses {...frame} />;
    default:
      return null;
  }
}
