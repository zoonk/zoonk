"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";

export function PrintBar({ label }: { label?: string }) {
  const t = useExtracted();

  return (
    <div className="contents print:hidden">
      <BottomBar>
        <BottomBarActions>
          <EnterButton onClick={() => globalThis.print()}>
            {label ??
              t({
                description:
                  "A button. Opens the browser's own way to print a page or save it as a PDF.",
                message: "Print or save as PDF",
              })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </div>
  );
}
