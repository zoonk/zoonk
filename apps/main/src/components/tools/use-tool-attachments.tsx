"use client";

import { type ToolBoxState } from "@zoonk/learn/tools/use-tool-box";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";

const attachments = createOnDemand(() => import("./tool-attachments-host"));

/** The chips and what's said about them, which a visitor who only types never loads. */
export function ToolAttachmentsSlot({
  box,
  part,
  standalone,
}: {
  box: ToolBoxState;
  part: "chips" | "notices";
  standalone: boolean;
}) {
  const Host = attachments.useModule({
    enabled: box.attached.length > 0 || box.material.failure !== null || box.capped,
  })?.ToolAttachmentsHost;

  return Host ? <Host box={box} part={part} standalone={standalone} /> : null;
}
