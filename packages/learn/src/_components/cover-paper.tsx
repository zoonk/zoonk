import { useId } from "react";
import { COVER_ART_WIDTH } from "./cover-size";

const STEP = 150;
const FIRST = 14;
/** The second copy stands half a step on, so the copies never line up in columns. */
const PLACES = [FIRST, FIRST + STEP / 2];
/** The card's padding and the width its words may take. */
const WORDS_END = 2 + 32;
const FADE = 5;
/** A narrower card has room for a copy or two, which look like smudges. */
const LEAST_WIDTH = 60;

/** It comes in after the words and is gone before the picture. */
const STYLE: React.CSSProperties = {
  maskComposite: "intersect",
  maskImage: `linear-gradient(to right, transparent ${WORDS_END}rem, #000 ${WORDS_END + FADE}rem), linear-gradient(to left, transparent ${COVER_ART_WIDTH}rem, #000 ${COVER_ART_WIDTH + FADE}rem)`,
  opacity: 0.18,
  width: `clamp(0px, (100% - ${LEAST_WIDTH}rem) * 9999, 100%)`,
};

/**
 * A cover's own mark, over and over, as wrapping paper: faint, and only in the room a wide card has
 * left between its words and its picture.
 */
export function CoverPaper({ children, size }: { children: React.ReactNode; size: number }) {
  const id = `paper-${useId().replaceAll(/[^\w-]/gu, "")}`;

  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 h-full"
      data-slot="cover-paper"
      focusable="false"
      style={STYLE}
    >
      <pattern
        height={STEP}
        id={id}
        patternTransform="rotate(-12)"
        patternUnits="userSpaceOnUse"
        width={STEP}
      >
        {PLACES.map((place) => (
          <svg height={size} key={place} width={size} x={place} y={place}>
            {children}
          </svg>
        ))}
      </pattern>
      <rect fill={`url(#${id})`} height="100%" width="100%" />
    </svg>
  );
}
