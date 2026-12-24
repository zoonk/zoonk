"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";

/** Any browser turns the page into a PDF or paper by itself. */
export function PrintBar({
  back,
  label,
}: {
  back?: React.ReactNode;
  /** What it saves, when that isn't the page on the screen. */
  label?: string;
}) {
  const t = useExtracted();

  return (
    <div className="contents print:hidden">
      <BottomBar>
        <BottomBarActions secondary={back}>
          <EnterButton onClick={() => globalThis.print()}>
            {label ??
              t({
                description:
                  "[button] Opens the browser's own way to print a page or save it as a PDF.",
                message: "Print or save as PDF",
              })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </div>
  );
}
