"use client";

import { RevealWhenShown } from "@zoonk/learn/_components/reveal-when-shown";
import { CircleX } from "lucide-react";
import { NotQuite } from "../../components/not-quite";

/**
 * Why a wrong try was wrong, when its card says; the try's own cue already says it was wrong. It
 * scrolls into sight when it appears under a tall board.
 */
export function MissNote({ explanation }: { explanation: string }) {
  return (
    <div className="bg-destructive/10 flex gap-2.5 rounded-xl px-3.5 py-3 text-sm leading-snug">
      <RevealWhenShown />
      <CircleX aria-hidden="true" className="text-destructive-text mt-0.5 size-4 shrink-0" />
      <p>
        <NotQuite reason={explanation} />
      </p>
    </div>
  );
}
