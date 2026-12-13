import { type BuddyGlasses } from "@zoonk/utils/buddy";
import { Suspense, use } from "react";
import { type drawEarnedGlasses } from "./earned-glasses";
import { type FrameProps, HIGHLIGHT, INK, ink, lens } from "./glasses-ink";

/**
 * `color` is the pair as worn. `outline` is the same paths stroked in the text color (`currentColor`)
 * with no lens, tint or shine, for a pair not earned yet.
 */
export type GlassesTone = "color" | "outline";

/**
 * The monocle's chain: `hanging` below the face on a whole buddy, `short` falling from the lens's
 * side when it's drawn alone, so it reads as a monocle, never a lone circle or a magnifier.
 */
export type MonocleChain = "hanging" | "short" | "none";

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

let earned: typeof drawEarnedGlasses | null = null;
let earnedLoad: Promise<typeof drawEarnedGlasses | null> | null = null;

/**
 * Loads every pair but the starting one, which most pages' first screen doesn't draw. A pair that
 * can't load draws nothing rather than breaking the buddy.
 */
export function preloadEarnedGlasses(): Promise<typeof drawEarnedGlasses | null> {
  earnedLoad ??= import("./earned-glasses").then(
    (loaded) => {
      earned = loaded.drawEarnedGlasses;
      return earned;
    },
    () => null,
  );

  return earnedLoad;
}

function EarnedFrame(props: Parameters<typeof drawEarnedGlasses>[0]) {
  const draw = earned ?? use(preloadEarnedGlasses());
  return draw?.(props) ?? null;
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

  if (glasses === "round") {
    return <RoundGlasses {...frame} />;
  }

  // Server-drawn glasses stay on screen while their code loads; a buddy drawn later finds it loaded.
  return (
    <Suspense>
      <EarnedFrame chain={chain} glasses={glasses} {...frame} />
    </Suspense>
  );
}
