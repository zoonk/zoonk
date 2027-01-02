import { readOklab } from "@zoonk/ui/lib/oklab";

/**
 * What stands behind a picture or a face: `learn` is Zoonk's own blue, `conversation` its teal,
 * `attention` the amber of what waits for a person's decision, and a company's is its own color.
 */
export type Ground =
  | "attention"
  | "conversation"
  | "learn"
  | "neutral"
  | {
      /** `#rrggbb`. */
      company: string | null | undefined;
    };

type GroundProps = { className?: string; style?: React.CSSProperties };

/** In a style, since a class only this uses would be in the stylesheet every page of Main waits for. */
const NEUTRAL = {
  style: { backgroundColor: "color-mix(in oklab, var(--muted) 70%, transparent)" },
} as const satisfies GroundProps;

const GROUNDS = {
  attention: { className: "bg-warning/15" },
  conversation: { className: "bg-kind-conversation/15" },
  learn: { className: "bg-success/15" },
  neutral: NEUTRAL,
} as const satisfies Readonly<Record<string, GroundProps>>;

const FULL_TURN = 360;
const HALF_TURN = 180;

/** Under this a color is a gray. */
const LEAST_CHROMA = 0.035;

/** From our red (5) through orange and our amber (70 to 80) to yellow: as a wash, any of these reads as one of the two. */
const OUR_HUES = { from: 338, to: 112 };

/** So a navy, a pastel and a neon all leave a wash someone can see, and none a loud one. */
const CHROMA = { least: 0.09, most: 0.17 };
const DAY = { least: 0.45, most: 0.68, share: 13 };
const NIGHT = { least: 0.72, most: 0.82, share: 17 };

function clamp(value: number, { least, most }: { least: number; most: number }): number {
  return Math.min(most, Math.max(least, value));
}

function toWash({
  chroma,
  hue,
  lightness,
  theme,
}: {
  chroma: number;
  hue: number;
  lightness: number;
  theme: typeof DAY;
}): string {
  const color = `oklch(${clamp(lightness, theme).toFixed(3)} ${clamp(chroma, CHROMA).toFixed(3)} ${hue.toFixed(1)})`;
  return `color-mix(in srgb, ${color} ${theme.share}%, var(--background))`;
}

function getCompanyGround(company: string | null | undefined): GroundProps {
  const color = readOklab(company ?? "");

  if (!color) {
    return NEUTRAL;
  }

  const { a, b, lightness } = color;
  const chroma = Math.hypot(a, b);
  const hue = ((Math.atan2(b, a) * HALF_TURN) / Math.PI + FULL_TURN) % FULL_TURN;

  if (chroma < LEAST_CHROMA || hue >= OUR_HUES.from || hue <= OUR_HUES.to) {
    return NEUTRAL;
  }

  const wash = { chroma, hue, lightness };

  return {
    style: {
      backgroundColor: `light-dark(${toWash({ ...wash, theme: DAY })}, ${toWash({ ...wash, theme: NIGHT })})`,
    },
  };
}

/** A company's color is neutral when it has no hue, or one that would read as our amber or red. */
export function getGround(ground: Ground): GroundProps {
  return typeof ground === "string" ? GROUNDS[ground] : getCompanyGround(ground.company);
}
