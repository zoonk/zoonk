"use client";

import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";
import { ToolChips, ToolNotices } from "@zoonk/learn/tools/tool-attachments";
import { type ToolBoxState } from "@zoonk/learn/tools/use-tool-box";

/**
 * Loaded once the box has material or something to say about it. On a public page, which carries
 * only its own words, it brings the app's catalog and adapters along; inside the app both are
 * already there.
 */
export function ToolAttachmentsHost({
  box,
  part,
  standalone,
}: {
  box: ToolBoxState;
  part: "chips" | "notices";
  standalone: boolean;
}) {
  const shown = part === "chips" ? <ToolChips box={box} /> : <ToolNotices box={box} />;

  if (!standalone) {
    return shown;
  }

  return (
    <InheritedLearnMessages>
      <MainLearnProvider>{shown}</MainLearnProvider>
    </InheritedLearnMessages>
  );
}
