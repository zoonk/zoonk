"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { SURFACE_CLASS } from "../_components/surface";
import { useLearnRoutes } from "../learn-context";
import { AttachControls } from "../onboarding/entry/attach-panel";
import { AttachedChips, UnreadableNote } from "../onboarding/entry/attached-chips";
import { type GoalAttachActions } from "../onboarding/onboarding-actions";
import { type ToolMaterial } from "./use-tool-material";

/** Under a guest's file refused for its size: an account takes it, and the words they typed stay. */
function OverBoundNote({ count }: { count: number }) {
  const t = useExtracted();
  const { signUp } = useLearnRoutes();

  return (
    <p className="text-muted-foreground text-sm" role="status">
      <a className="text-foreground font-medium underline underline-offset-4" href={signUp}>
        {t("Create a free account")}
      </a>{" "}
      {t({
        description:
          "After the link “Create a free account”, under a file a visitor without one attached that's past what a visitor can add (more than one page, too much text or too big). {count} is how many such files.",
        message: "{count, plural, one {to add it.} other {to add them.}}",
        values: { count },
      })}
    </p>
  );
}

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
  const overBound = material.attached.filter((item) => item.overBound).length;

  return (
    <div className="flex flex-col gap-3 empty:hidden">
      {material.attached.length > 0 && (
        <AttachedChips items={material.attached} onRemove={material.remove} />
      )}

      <UnreadableNote items={material.attached} />

      {overBound > 0 && <OverBoundNote count={overBound} />}

      {material.open && (
        <div className={cn(SURFACE_CLASS, "flex flex-col gap-3 p-4")} data-slot="tool-attach">
          <AttachControls
            attach={attach}
            autoFocus
            language={language}
            onAttached={material.add}
            onOverBound={material.refuse}
          />
        </div>
      )}
    </div>
  );
}
