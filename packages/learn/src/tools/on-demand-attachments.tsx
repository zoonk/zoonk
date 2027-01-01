"use client";

import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type ToolBoxState } from "./use-tool-box";

const attachments = createOnDemand(() => import("./tool-attachments"));

/** The box holds material, or has something to say about it. */
export function hasToolMaterial(box: ToolBoxState): boolean {
  return box.attached.length > 0 || box.material.failure !== null || box.capped;
}

/** `ToolChips` on a page most people only read: loaded once the box holds something. */
export function OnDemandToolChips({ box }: { box: ToolBoxState }) {
  const Chips = attachments.useModule({ enabled: hasToolMaterial(box) })?.ToolChips;
  return Chips ? <Chips box={box} /> : null;
}

/** `ToolNotices`, on the same terms. */
export function OnDemandToolNotices({ box }: { box: ToolBoxState }) {
  const Notices = attachments.useModule({ enabled: hasToolMaterial(box) })?.ToolNotices;
  return Notices ? <Notices box={box} /> : null;
}
