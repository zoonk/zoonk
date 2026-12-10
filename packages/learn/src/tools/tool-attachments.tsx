"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { SURFACE_CLASS } from "../_components/surface";
import { AttachControls } from "../onboarding/entry/attach-panel";
import { AttachedChips, UnreadableNote } from "../onboarding/entry/attached-chips";
import { type GoalAttachActions } from "../onboarding/onboarding-actions";
import { type ToolMaterial } from "./use-tool-material";

/** The attached material's chips under the box, and the ways to add more while the paperclip is open. */
export function ToolAttachments({
  attach,
  language,
  material,
}: {
  attach: GoalAttachActions;
  language: string;
  material: ToolMaterial;
}) {
  return (
    <div className="flex flex-col gap-3 empty:hidden">
      {material.attached.length > 0 && (
        <AttachedChips items={material.attached} onRemove={material.remove} />
      )}

      <UnreadableNote items={material.attached} />

      {material.open && (
        <div className={cn(SURFACE_CLASS, "flex flex-col gap-3 p-4")} data-slot="tool-attach">
          <AttachControls attach={attach} autoFocus language={language} onAttached={material.add} />
        </div>
      )}
    </div>
  );
}
