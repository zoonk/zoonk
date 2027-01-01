import { cn } from "@zoonk/ui/lib/utils";
import { FACE_GROUNDS, type FaceLook } from "./face-look";
import { EXPRESSIONS, type FaceMood } from "./face-mood";
import {
  EYE,
  EYES,
  FACE_BOX,
  type FacePart,
  INK,
  MOOD_LINE,
  MOUTH,
  OPEN_MOUTH,
  getFaceParts,
  getMouthColor,
} from "./face-parts";

/** It holds still for whoever asked for less motion: the token is 0 there. */
const MOVES_CLASS = "transition-[d,scale,translate] duration-settle ease-out";

function Parts({ parts }: { parts: readonly FacePart[] }) {
  return parts.map(({ fill = "none", opacity, path, stroke, width }) => (
    <path
      d={path}
      fill={fill}
      fillRule="evenodd"
      key={path + fill}
      opacity={opacity}
      stroke={stroke}
      strokeWidth={width}
    />
  ));
}

/** The attribute is for browsers that don't move a path, which go straight to the next one. */
function Line({ path, stroke }: { path: string; stroke: string }) {
  return (
    <path
      className={MOVES_CLASS}
      d={path}
      fill="none"
      stroke={stroke}
      strokeWidth={MOOD_LINE}
      // oxlint-disable-next-line id-length -- CSS calls it that.
      style={{ d: `path("${path}")` }}
    />
  );
}

function Eye({ at, look }: { at: number; look: { away: number; open: number; wide?: number } }) {
  return (
    <ellipse
      className={cn(MOVES_CLASS, "origin-center transform-fill")}
      cx={at}
      cy={EYES.top}
      fill={INK}
      rx={EYE.width}
      ry={EYE.height}
      style={{ scale: `${look.wide ?? 1} ${look.open}`, translate: `${look.away}px 0` }}
    />
  );
}

/**
 * Somebody made up, drawn whole in the box it's given. Their words are beside it, so a screen reader
 * skips it. Another `mood` moves only their brows, eyes and mouth.
 */
export function FaceDrawing({
  className,
  isTalking = false,
  look,
  mood = "listening",
}: {
  className?: string;
  isTalking?: boolean;
  look: FaceLook;
  mood?: FaceMood;
}) {
  const { behind, over } = getFaceParts(look);
  const { brows, look: eyes, mouth } = EXPRESSIONS[mood];

  return (
    <svg
      aria-hidden="true"
      className={cn("size-full forced-color-adjust-none", className)}
      data-mood={mood}
      data-slot="face-drawing"
      focusable="false"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox={`0 0 ${FACE_BOX} ${FACE_BOX}`}
    >
      <rect fill={FACE_GROUNDS[look.clothesColor]} height={FACE_BOX} width={FACE_BOX} />
      <Parts parts={behind} />
      {isTalking ? (
        <path d={OPEN_MOUTH} fill={MOUTH} stroke={INK} strokeWidth={MOOD_LINE} />
      ) : (
        <Line path={mouth} stroke={getMouthColor(look)} />
      )}
      <Eye at={EYES.left} look={eyes} />
      <Eye at={EYES.right} look={eyes} />
      <Parts parts={over} />
      <Line path={brows[0]} stroke={INK} />
      <Line path={brows[1]} stroke={INK} />
    </svg>
  );
}
