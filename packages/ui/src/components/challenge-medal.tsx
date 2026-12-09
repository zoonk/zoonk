import { cn } from "@zoonk/ui/lib/utils";
import { useId } from "react";
import { buddyDefId, buddyDefUrl } from "./_buddy/buddy-parts";
import { Trickster } from "./trickster";

export type MedalTier = "bronze" | "silver" | "gold";

/**
 * `color` is a tier reached. `outline` is the same rim in the text color with an empty middle,
 * for a tier not reached yet.
 */
export type MedalTone = "color" | "outline";

const METAL: Record<MedalTier, { edge: string; field: string; stops: readonly string[] }> = {
  bronze: { edge: "#7a3f17", field: "#fdf0e4", stops: ["#f6c196", "#cd8049", "#8f4f24"] },
  gold: { edge: "#a8690c", field: "#fff6dc", stops: ["#ffe9a8", "#f2b53c", "#c27d12"] },
  silver: { edge: "#5d6776", field: "#f1f4f8", stops: ["#fbfcfe", "#b9c2ce", "#7f8a99"] },
};

/** Sixteen scallops around the gold rim, so it reads apart from the others even in one color. */
const SCALLOPED_RIM =
  "M41.51 7.34 Q50 -1.2 58.49 7.34 Q69.59 2.7 74.17 13.83 Q86.2 13.8 86.17 25.83 Q97.3 30.41 92.66 41.51 Q101.2 50 92.66 58.49 Q97.3 69.59 86.17 74.17 Q86.2 86.2 74.17 86.17 Q69.59 97.3 58.49 92.66 Q50 101.2 41.51 92.66 Q30.41 97.3 25.83 86.17 Q13.8 86.2 13.83 74.17 Q2.7 69.59 7.34 58.49 Q-1.2 50 7.34 41.51 Q2.7 30.41 13.83 25.83 Q13.8 13.8 25.83 13.83 Q30.41 2.7 41.51 7.34 Z";

const FIELD_RADIUS = 32;

/** The rim's shape tells the tier: bronze one plain band, silver two rings, gold scalloped. */
function Rim({ outline, tier, uid }: { outline: boolean; tier: MedalTier; uid: string }) {
  const metal = METAL[tier];
  const line = outline ? "currentColor" : metal.edge;
  const fill = outline ? "none" : buddyDefUrl(uid, "metal");
  const width = outline ? 4 : 2.4;

  return (
    <>
      {tier === "gold" ? (
        <path
          d={SCALLOPED_RIM}
          fill={fill}
          stroke={line}
          strokeLinejoin="round"
          strokeWidth={width}
        />
      ) : (
        <circle cx="50" cy="50" fill={fill} r="47" stroke={line} strokeWidth={width} />
      )}
      {tier === "silver" && (
        <circle cx="50" cy="50" fill="none" r="40" stroke={line} strokeWidth={outline ? 4 : 3.4} />
      )}
      {tier === "gold" && (
        <circle
          cx="50"
          cy="50"
          fill="none"
          r="38.5"
          stroke={line}
          strokeWidth={outline ? 4 : 2.6}
        />
      )}
      <circle
        cx="50"
        cy="50"
        fill={outline ? "none" : metal.field}
        r={FIELD_RADIUS}
        stroke={line}
        strokeWidth={width}
      />
      {!outline && (
        <path
          d="M64 14.5 A38 38 0 0 1 85.5 36"
          fill="none"
          opacity=".7"
          stroke="#fff"
          strokeLinecap="round"
          strokeWidth="3"
        />
      )}
    </>
  );
}

/**
 * The Challenge wins medal: the Trickster beaten, inside a rim that changes with the tier. Size it
 * with `className` (`size-11` by default); it stays readable from 16px. Omit `label` only when
 * adjacent text already says what it is.
 */
function ChallengeMedal({
  className,
  label,
  tier,
  tone = "color",
}: {
  className?: string;
  label?: string;
  tier: MedalTier;
  tone?: MedalTone;
}) {
  const uid = useId().replaceAll(/[^\w-]/gu, "");
  const outline = tone === "outline";
  const metal = METAL[tier];

  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("relative inline-block size-11 shrink-0", className)}
      data-slot="challenge-medal"
      data-tier={tier}
      data-tone={tone}
      role={label ? "img" : undefined}
    >
      <svg
        aria-hidden
        className="absolute inset-0 size-full overflow-visible"
        focusable="false"
        viewBox="0 0 100 100"
      >
        {!outline && (
          <defs>
            <linearGradient id={buddyDefId(uid, "metal")} x1="0" x2="1" y1="0" y2="1">
              {metal.stops.map((color, index) => (
                <stop key={color} offset={index / (metal.stops.length - 1)} stopColor={color} />
              ))}
            </linearGradient>
          </defs>
        )}
        <Rim outline={outline} tier={tier} uid={uid} />
      </svg>
      {!outline && (
        <Trickster
          className="absolute top-[7.6%] left-[13.8%] size-[72.3%]"
          expression="defeated"
          view="face"
        />
      )}
    </span>
  );
}

export { ChallengeMedal };
