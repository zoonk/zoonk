"use client";

import { Paperclip } from "../onboarding/entry/paperclip";
import { type ToolBoxState } from "./use-tool-box";

/** Adds a file or a photo to a box, until it holds all it can. A visitor past their own limit has none. */
export function ToolPaperclip({ box, label }: { box: ToolBoxState; label: string }) {
  return (
    !box.capped && (
      <Paperclip
        canAttach
        full={box.material.left <= 0}
        label={label}
        onAsk={box.material.askAccount}
        onFiles={box.material.addFiles}
      />
    )
  );
}
