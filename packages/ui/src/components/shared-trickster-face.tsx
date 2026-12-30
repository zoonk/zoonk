"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { createContext, use, useId } from "react";
import { TRICKSTER_FACE_BOX } from "./_trickster/trickster-head";
import { TricksterFace, TricksterFaceArt } from "./trickster-face";

const SharedFace = createContext<string | null>(null);

/** Around a long list with his face in many rows: he's drawn once, and each row shows that drawing. */
export function SharedTricksterFaces({ children }: { children: React.ReactNode }) {
  const uid = useId().replaceAll(/[^\w-]/gu, "");
  const id = `${uid}-face`;

  return (
    <SharedFace value={id}>
      <svg aria-hidden="true" className="absolute" focusable="false" height="0" width="0">
        <defs>
          <g id={id}>
            <TricksterFaceArt expression="sly" uid={uid} />
          </g>
        </defs>
      </svg>
      {children}
    </SharedFace>
  );
}

export function SharedTricksterFace({ className }: { className?: string }) {
  const id = use(SharedFace);

  if (!id) {
    return <TricksterFace className={className} />;
  }

  return (
    <svg
      aria-hidden="true"
      className={cn("size-24 shrink-0 overflow-visible", className)}
      data-slot="trickster"
      focusable="false"
      viewBox={TRICKSTER_FACE_BOX}
    >
      <use href={`#${id}`} />
    </svg>
  );
}
