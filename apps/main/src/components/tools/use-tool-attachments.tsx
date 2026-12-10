"use client";

import { type ToolMaterial } from "@zoonk/learn/tools/use-tool-material";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";

const attachments = createOnDemand(() => import("./tool-attachments-host"));

/** The chips and the ways to add material, which a visitor who only types never loads. */
export function ToolAttachmentsSlot({
  language,
  material,
  standalone,
}: {
  language: string;
  material: ToolMaterial;
  standalone: boolean;
}) {
  const Host = attachments.useModule({
    enabled: material.open || material.attached.length > 0,
  })?.ToolAttachmentsHost;

  return Host ? <Host language={language} material={material} standalone={standalone} /> : null;
}
