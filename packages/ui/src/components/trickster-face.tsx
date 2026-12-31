import { cn } from "@zoonk/ui/lib/utils";
import { useId } from "react";
import { Part } from "./_character/part";
import {
  DefeatedFace,
  SlyFace,
  TRICKSTER_FACE_BOX,
  TRICKSTER_POSES,
  TricksterHead,
  TricksterHeadDefs,
} from "./_trickster/trickster-head";

type Expression = "defeated" | "sly";

/** What the face's `svg` holds, in `TRICKSTER_FACE_BOX`. */
export function TricksterFaceArt({ expression, uid }: { expression: Expression; uid: string }) {
  const pose = TRICKSTER_POSES[expression];

  return (
    <>
      <defs>
        <TricksterHeadDefs expressions={[expression]} uid={uid} />
      </defs>
      <Part name="body" pivot={[72, 142]} pose={pose.body}>
        <Part name="head" pivot={[72, 140]}>
          <TricksterHead
            crown={pose.crown}
            face={
              <g data-face={expression}>
                {expression === "defeated" ? <DefeatedFace uid={uid} /> : <SlyFace uid={uid} />}
              </g>
            }
            uid={uid}
          />
        </Part>
      </Part>
    </>
  );
}

/**
 * His face view, as `Trickster` draws it, without the rest of him: a stop's mark, and the Challenge
 * wins medal's middle, beaten.
 */
export function TricksterFace({
  className,
  expression = "sly",
}: {
  className?: string;
  expression?: Expression;
}) {
  const uid = useId().replaceAll(/[^\w-]/gu, "");

  return (
    <svg
      aria-hidden
      className={cn("size-24 shrink-0 overflow-visible", className)}
      data-slot="trickster"
      focusable="false"
      viewBox={TRICKSTER_FACE_BOX}
    >
      <TricksterFaceArt expression={expression} uid={uid} />
    </svg>
  );
}
