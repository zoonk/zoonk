"use client";

import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";
import { TOOL_ATTACH_ACTIONS } from "@/lib/tools/tool-attach-actions";
import { ToolAttachments } from "@zoonk/learn/tools/tool-attachments";
import { type ToolMaterial } from "@zoonk/learn/tools/use-tool-material";

/**
 * Loaded with the first tap on the paperclip. On a public page, which carries only its own words,
 * it brings the app's catalog and adapters along; inside the app both are already there.
 */
export function ToolAttachmentsHost({
  language,
  material,
  standalone,
}: {
  language: string;
  material: ToolMaterial;
  standalone: boolean;
}) {
  const attachments = (
    <ToolAttachments attach={TOOL_ATTACH_ACTIONS} language={language} material={material} />
  );

  if (!standalone) {
    return attachments;
  }

  return (
    <InheritedLearnMessages>
      <MainLearnProvider>{attachments}</MainLearnProvider>
    </InheritedLearnMessages>
  );
}
