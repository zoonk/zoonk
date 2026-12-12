"use client";

import { useExtracted } from "next-intl";
import { useLearnRoutes } from "../learn-context";
import { MaterialNotices } from "../onboarding/entry/attach-notices";
import { AttachedChips } from "../onboarding/entry/attached-chips";
import { PastedTextSheet } from "../onboarding/entry/pasted-text-sheet";
import { type ToolBoxState } from "./use-tool-box";

/** Under a guest's material refused whole: an account takes it, and the words they typed stay. */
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
          "After the link “Create a free account”, under material a visitor without one added to a free tool's box (a file, a photo or pasted text) that's past what a visitor can add: more than one page, too much text or too big. “It” is that material, whatever its kind, so never call it a file. {count} is how many such pieces.",
        message: "{count, plural, one {to add it.} other {to add them.}}",
        values: { count },
      })}
    </p>
  );
}

/** The material's chips in a tool's box. */
export function ToolChips({ box }: { box: ToolBoxState }) {
  return box.attached.length > 0 ? (
    <AttachedChips items={box.attached} onOpen={box.pasted.open} onRemove={box.material.remove} />
  ) : null;
}

/** What's said under a tool's box about its material, and a pasted text opened to be read. */
export function ToolNotices({ box }: { box: ToolBoxState }) {
  const overBound = box.attached.filter((item) => item.overBound).length;

  return (
    <>
      <MaterialNotices
        added={box.added}
        attached={box.attached}
        capped={box.capped}
        failure={box.material.failure}
      >
        {overBound > 0 && <OverBoundNote count={overBound} />}
      </MaterialNotices>

      <PastedTextSheet
        fits={box.pasted.fits}
        item={box.pasted.opened}
        onClose={box.pasted.close}
        onPutBack={box.pasted.putBack}
        onRemove={box.pasted.remove}
      />
    </>
  );
}
